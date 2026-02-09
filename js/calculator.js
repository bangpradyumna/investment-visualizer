/**
 * CapFlow - Cap Table Calculator
 * Handles dilution calculations for all investment types
 */

const Calculator = {
    /**
     * Calculate the complete cap table for a scenario
     * @param {Scenario} scenario 
     * @returns {Array<CapTableEntry>}
     */
    calculateCapTable(scenario) {
        const { Founder, CapTableEntry, formatCurrency } = window.CapFlow;

        if (!scenario || scenario.founders.length === 0) {
            return [];
        }

        // Start with initial share allocation to founders
        let totalShares = scenario.initialShares;
        const shareholdings = new Map(); // Map of id -> { name, type, shares, source }

        // Initialize founder shares based on their percentages
        scenario.founders.forEach(founder => {
            const shares = Math.round((founder.equityPercent / 100) * totalShares);
            shareholdings.set(founder.id, {
                name: founder.name,
                type: 'founder',
                shares: shares,
                source: founder
            });
        });

        // Track SAFE/convertible holders for later conversion
        const pendingConversions = [];

        // Process each stage in order
        scenario.stages.forEach((stage, stageIndex) => {
            stage.investments.forEach(investment => {
                switch (investment.type) {
                    case 'equity':
                        this.processEquityInvestment(investment, shareholdings, totalShares, (newShares) => {
                            totalShares = newShares;
                        });
                        break;

                    case 'isafe':
                        // SAFEs convert when there's a priced round
                        // Check if there's a subsequent equity round to convert into
                        const hasSubsequentPricedRound = this.hasSubsequentPricedRound(scenario, stageIndex);
                        if (hasSubsequentPricedRound) {
                            pendingConversions.push({
                                investment,
                                stageIndex,
                                convertAtStage: hasSubsequentPricedRound.stageIndex
                            });
                        } else {
                            // Show as pending/unconverted SAFE
                            shareholdings.set(investment.id, {
                                name: investment.investorName + ' (iSAFE - Pending)',
                                type: 'investor',
                                shares: 0,
                                percentage: 0,
                                source: investment,
                                isPending: true,
                                pendingAmount: investment.amount
                            });
                        }
                        break;

                    case 'ccps':
                        this.processCCPSInvestment(investment, shareholdings, totalShares, (newShares) => {
                            totalShares = newShares;
                        });
                        break;

                    case 'convertible':
                        // Similar to SAFE but with interest accrual
                        const hasNextRound = this.hasSubsequentPricedRound(scenario, stageIndex);
                        if (hasNextRound) {
                            pendingConversions.push({
                                investment,
                                stageIndex,
                                convertAtStage: hasNextRound.stageIndex,
                                isConvertible: true
                            });
                        } else {
                            shareholdings.set(investment.id, {
                                name: investment.investorName + ' (Note - Pending)',
                                type: 'investor',
                                shares: 0,
                                percentage: 0,
                                source: investment,
                                isPending: true,
                                pendingAmount: investment.amount
                            });
                        }
                        break;
                }
            });

            // Process conversions at this stage
            pendingConversions
                .filter(pc => pc.convertAtStage === stageIndex)
                .forEach(pc => {
                    const pricedRound = this.getPricedRoundAtStage(scenario, stageIndex);
                    if (pricedRound) {
                        if (pc.isConvertible) {
                            this.convertConvertibleNote(pc.investment, pricedRound, shareholdings, totalShares, (newShares) => {
                                totalShares = newShares;
                            });
                        } else {
                            this.convertSAFE(pc.investment, pricedRound, shareholdings, totalShares, (newShares) => {
                                totalShares = newShares;
                            });
                        }
                    }
                });
        });

        // Handle ESOP pool if configured
        if (scenario.esop && scenario.esop.percentage > 0) {
            this.processESOPPool(scenario.esop, shareholdings, totalShares, (newShares) => {
                totalShares = newShares;
            });
        }

        // Convert to CapTableEntry array with percentages
        const capTable = [];
        shareholdings.forEach((holding, id) => {
            const percentage = totalShares > 0 ? (holding.shares / totalShares) * 100 : 0;
            capTable.push(new CapTableEntry(
                holding.name,
                holding.type,
                holding.shares,
                percentage,
                holding.source
            ));
        });

        // Sort: founders first, then investors by percentage descending, then ESOP
        capTable.sort((a, b) => {
            const typeOrder = { founder: 0, investor: 1, esop: 2 };
            if (typeOrder[a.type] !== typeOrder[b.type]) {
                return typeOrder[a.type] - typeOrder[b.type];
            }
            return b.percentage - a.percentage;
        });

        return capTable;
    },

    /**
     * Process a priced equity round
     */
    processEquityInvestment(investment, shareholdings, currentTotalShares, updateTotal) {
        // Calculate based on pre-money valuation
        const preMoney = investment.preMoney;
        const investmentAmount = investment.amount;
        const postMoney = preMoney + investmentAmount;

        // Price per share based on pre-money and current shares
        const pricePerShare = preMoney / currentTotalShares;

        // New shares issued
        const newShares = Math.round(investmentAmount / pricePerShare);

        shareholdings.set(investment.id, {
            name: investment.investorName,
            type: 'investor',
            shares: newShares,
            source: investment
        });

        // Update total
        updateTotal(currentTotalShares + newShares);
    },

    /**
     * Process CCPS investment with valuation cap and discount
     * CCPS converts at the LOWER of: valuation cap OR discounted pre-money
     */
    processCCPSInvestment(investment, shareholdings, currentTotalShares, updateTotal) {
        const preMoney = investment.preMoney;
        const investmentAmount = investment.amount;
        const cap = investment.valuationCap || 0;
        const discount = (investment.discount || 0) / 100; // Convert percentage to decimal

        // Calculate effective valuation (similar to SAFE/convertible conversion logic)
        // Equity is based on the LOWER of: valuation cap OR discounted pre-money
        let effectiveValuation = preMoney;

        // Apply discount if specified
        if (discount > 0) {
            const discountedValuation = preMoney * (1 - discount);
            effectiveValuation = discountedValuation;
        }

        // Apply valuation cap if specified and lower than discounted valuation
        if (cap > 0 && cap < effectiveValuation) {
            effectiveValuation = cap;
        }

        // Calculate shares based on effective valuation
        const pricePerShare = effectiveValuation / currentTotalShares;
        const newShares = Math.round(investmentAmount / pricePerShare);

        shareholdings.set(investment.id, {
            name: investment.investorName + ' (CCPS)',
            type: 'investor',
            shares: newShares,
            source: investment,
            isCCPS: true,
            effectiveValuation: effectiveValuation, // Store for debugging
            liquidationPref: investment.liquidationPref,
            antiDilution: investment.antiDilution
        });

        updateTotal(currentTotalShares + newShares);
    },

    /**
     * Convert a SAFE/iSAFE at a priced round
     * SAFE converts at the LOWER of: valuation cap OR discounted round valuation
     */
    convertSAFE(safeInvestment, pricedRoundInvestment, shareholdings, currentTotalShares, updateTotal) {
        const safeAmount = safeInvestment.amount;
        const cap = safeInvestment.valuationCap || 0; // Default to 0 if undefined
        const discount = (safeInvestment.discount || 0) / 100; // Default to 0 if undefined

        // Get the valuation from the priced round
        const roundValuation = pricedRoundInvestment.preMoney;

        // Determine effective valuation for SAFE conversion
        // Use whichever is lower: cap or discounted round valuation
        let effectiveValuation = roundValuation;

        // Apply discount first if specified
        if (discount > 0) {
            const discountedValuation = roundValuation * (1 - discount);
            effectiveValuation = discountedValuation;
        }

        // Apply valuation cap if specified and lower than current effective
        if (cap > 0 && cap < effectiveValuation) {
            effectiveValuation = cap;
        }

        // Calculate shares at effective valuation
        const pricePerShare = effectiveValuation / currentTotalShares;
        const newShares = Math.round(safeAmount / pricePerShare);

        shareholdings.set(safeInvestment.id, {
            name: safeInvestment.investorName,
            type: 'investor',
            shares: newShares,
            source: safeInvestment,
            effectiveValuation: effectiveValuation
        });

        updateTotal(currentTotalShares + newShares);
    },

    /**
     * Convert a convertible note at a priced round
     * Converts principal + accrued interest at the LOWER of: cap OR discounted valuation
     */
    convertConvertibleNote(note, pricedRoundInvestment, shareholdings, currentTotalShares, updateTotal) {
        // Calculate accumulated interest (simple interest model)
        const principal = note.amount || 0;
        const annualRate = (note.interestRate || 0) / 100;
        const months = note.maturityMonths || 0;
        const years = months / 12;
        const accruedInterest = principal * annualRate * years;
        const totalAmount = principal + accruedInterest;

        const cap = note.valuationCap || 0;
        const discount = (note.discount || 0) / 100;
        const roundValuation = pricedRoundInvestment.preMoney;

        let effectiveValuation = roundValuation;

        // Apply discount first if specified
        if (discount > 0) {
            const discountedValuation = roundValuation * (1 - discount);
            effectiveValuation = discountedValuation;
        }

        // Apply valuation cap if specified and lower than current effective
        if (cap > 0 && cap < effectiveValuation) {
            effectiveValuation = cap;
        }

        const pricePerShare = effectiveValuation / currentTotalShares;
        const newShares = Math.round(totalAmount / pricePerShare);

        shareholdings.set(note.id, {
            name: note.investorName,
            type: 'investor',
            shares: newShares,
            source: note,
            effectiveValuation: effectiveValuation,
            convertedAmount: totalAmount // Include interest for transparency
        });

        updateTotal(currentTotalShares + newShares);
    },

    /**
     * Process ESOP pool
     */
    processESOPPool(esop, shareholdings, currentTotalShares, updateTotal) {
        if (esop.timing === 'pre-money') {
            // Pre-money: ESOP dilutes only founders
            // Calculate ESOP shares as percentage of post-ESOP total
            const esopPercent = esop.percentage / 100;
            // newTotal = currentTotal / (1 - esopPercent)
            const newTotal = Math.round(currentTotalShares / (1 - esopPercent));
            const esopShares = newTotal - currentTotalShares;

            shareholdings.set(esop.id, {
                name: 'ESOP Pool',
                type: 'esop',
                shares: esopShares,
                source: esop
            });

            updateTotal(newTotal);
        } else {
            // Post-money: ESOP dilutes everyone proportionally
            const esopPercent = esop.percentage / 100;
            const esopShares = Math.round(currentTotalShares * esopPercent / (1 - esopPercent));

            shareholdings.set(esop.id, {
                name: 'ESOP Pool',
                type: 'esop',
                shares: esopShares,
                source: esop
            });

            updateTotal(currentTotalShares + esopShares);
        }
    },

    /**
     * Check if there's a subsequent priced round for SAFE/convertible conversion
     */
    hasSubsequentPricedRound(scenario, currentStageIndex) {
        for (let i = currentStageIndex + 1; i < scenario.stages.length; i++) {
            const stage = scenario.stages[i];
            const pricedInvestment = stage.investments.find(inv =>
                inv.type === 'equity' || inv.type === 'ccps'
            );
            if (pricedInvestment) {
                return { stageIndex: i, investment: pricedInvestment };
            }
        }
        return null;
    },

    /**
     * Get the first priced round investment at a stage
     */
    getPricedRoundAtStage(scenario, stageIndex) {
        const stage = scenario.stages[stageIndex];
        if (!stage) return null;
        return stage.investments.find(inv =>
            inv.type === 'equity' || inv.type === 'ccps'
        );
    },

    /**
     * Calculate dilution waterfall - how ownership changed across stages
     */
    calculateDilutionWaterfall(scenario) {
        if (!scenario || scenario.founders.length === 0) {
            return [];
        }

        const waterfall = [];
        const runningOwnership = new Map();

        // Initial state
        scenario.founders.forEach(f => {
            runningOwnership.set(f.id, {
                name: f.name,
                percentage: f.equityPercent
            });
        });

        waterfall.push({
            stage: 'Founding',
            ownership: new Map(runningOwnership),
            founderTotal: scenario.founders.reduce((sum, f) => sum + f.equityPercent, 0)
        });

        // Process each stage
        let totalShares = scenario.initialShares;

        scenario.stages.forEach(stage => {
            const stageRaised = stage.getTotalRaised();
            if (stageRaised === 0) return;

            // Find a priced round to get valuation
            const pricedInv = stage.investments.find(i =>
                (i.type === 'equity' || i.type === 'ccps') && i.preMoney > 0
            );

            if (pricedInv) {
                const preMoney = pricedInv.preMoney;
                const investorPercent = (stageRaised / (preMoney + stageRaised)) * 100;
                const dilutionFactor = 1 - (investorPercent / 100);

                // Dilute existing holders
                runningOwnership.forEach((holder, id) => {
                    holder.percentage *= dilutionFactor;
                });

                waterfall.push({
                    stage: stage.displayName,
                    ownership: new Map(runningOwnership),
                    founderTotal: Array.from(runningOwnership.values())
                        .reduce((sum, h) => sum + h.percentage, 0),
                    raised: stageRaised,
                    dilution: investorPercent
                });
            }
        });

        return waterfall;
    },

    /**
     * Get summary statistics for a scenario
     */
    getScenarioSummary(scenario, capTable) {
        const { formatCurrency, formatUsdOnly } = window.CapFlow;

        if (!scenario || !capTable || capTable.length === 0) {
            return {
                valuation: '-',
                totalRaised: '-',
                founderStake: '-'
            };
        }

        // Calculate total raised
        const totalRaised = scenario.stages.reduce((sum, stage) =>
            sum + stage.investments.reduce((s, inv) => s + inv.amount, 0), 0);

        // Get latest valuation
        let latestValuation = 0;
        scenario.stages.forEach(stage => {
            stage.investments.forEach(inv => {
                if ((inv.type === 'equity' || inv.type === 'ccps') && inv.preMoney > 0) {
                    const postMoney = inv.preMoney + inv.amount;
                    if (postMoney > latestValuation) {
                        latestValuation = postMoney;
                    }
                }
            });
        });

        // Calculate founder stake
        const founderStake = capTable
            .filter(entry => entry.type === 'founder')
            .reduce((sum, entry) => sum + entry.percentage, 0);

        return {
            valuation: latestValuation > 0
                ? `₹${formatCurrency(latestValuation)} <span class="usd-amount">${formatUsdOnly(latestValuation)}</span>`
                : '-',
            totalRaised: totalRaised > 0
                ? `₹${formatCurrency(totalRaised)} <span class="usd-amount">${formatUsdOnly(totalRaised)}</span>`
                : '-',
            founderStake: founderStake > 0 ? founderStake.toFixed(1) + '%' : '-'
        };
    }
};

// Export
window.CapFlow = window.CapFlow || {};
window.CapFlow.Calculator = Calculator;
