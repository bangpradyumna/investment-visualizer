/**
 * CapFlow - Data Models
 * Core data structures for scenarios, stages, and investments
 */

// Generate unique IDs
function generateId() {
    return 'id_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

/**
 * Scenario - A complete funding scenario with founders and stages
 */
class Scenario {
    constructor(name = 'New Scenario') {
        this.id = generateId();
        this.name = name;
        this.createdAt = new Date().toISOString();
        this.updatedAt = new Date().toISOString();
        this.founders = []; // Array of Founder objects
        this.stages = [];   // Array of FundingStage objects
        this.esop = null;   // ESOP configuration
        this.initialShares = 10000000; // 1 crore shares initial
    }

    addFounder(name, equityPercent) {
        const founder = new Founder(name, equityPercent);
        this.founders.push(founder);
        this.updatedAt = new Date().toISOString();
        return founder;
    }

    removeFounder(founderId) {
        this.founders = this.founders.filter(f => f.id !== founderId);
        this.updatedAt = new Date().toISOString();
    }

    addStage(type, name) {
        const stage = new FundingStage(type, name);
        this.stages.push(stage);
        this.updatedAt = new Date().toISOString();
        return stage;
    }

    removeStage(stageId) {
        this.stages = this.stages.filter(s => s.id !== stageId);
        this.updatedAt = new Date().toISOString();
    }

    getStage(stageId) {
        return this.stages.find(s => s.id === stageId);
    }

    setEsop(percentage, timing) {
        this.esop = new ESOPPool(percentage, timing);
        this.updatedAt = new Date().toISOString();
    }

    toJSON() {
        return {
            id: this.id,
            name: this.name,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            founders: this.founders.map(f => f.toJSON()),
            stages: this.stages.map(s => s.toJSON()),
            esop: this.esop ? this.esop.toJSON() : null,
            initialShares: this.initialShares
        };
    }

    static fromJSON(json) {
        const scenario = new Scenario(json.name);
        scenario.id = json.id;
        scenario.createdAt = json.createdAt;
        scenario.updatedAt = json.updatedAt;
        scenario.founders = json.founders.map(f => Founder.fromJSON(f));
        scenario.stages = json.stages.map(s => FundingStage.fromJSON(s));
        scenario.esop = json.esop ? ESOPPool.fromJSON(json.esop) : null;
        scenario.initialShares = json.initialShares || 10000000;
        return scenario;
    }
}

/**
 * Founder - A founding team member
 */
class Founder {
    constructor(name, equityPercent) {
        this.id = generateId();
        this.name = name;
        this.equityPercent = equityPercent; // Initial equity percentage
    }

    toJSON() {
        return {
            id: this.id,
            name: this.name,
            equityPercent: this.equityPercent
        };
    }

    static fromJSON(json) {
        const founder = new Founder(json.name, json.equityPercent);
        founder.id = json.id;
        return founder;
    }
}

/**
 * FundingStage - A funding round (Seed, Series A, etc.)
 */
class FundingStage {
    constructor(type, customName = '') {
        this.id = generateId();
        this.type = type; // pre-seed, seed, series-a, series-b, etc.
        this.customName = customName;
        this.investments = []; // Array of Investment objects
    }

    get displayName() {
        if (this.customName) return this.customName;
        const typeNames = {
            'pre-seed': 'Pre-Seed',
            'seed': 'Seed',
            'series-a': 'Series A',
            'series-b': 'Series B',
            'series-c': 'Series C',
            'series-d': 'Series D+',
            'bridge': 'Bridge Round'
        };
        return typeNames[this.type] || this.type;
    }

    addInvestment(investment) {
        this.investments.push(investment);
        return investment;
    }

    removeInvestment(investmentId) {
        this.investments = this.investments.filter(i => i.id !== investmentId);
    }

    getInvestment(investmentId) {
        return this.investments.find(i => i.id === investmentId);
    }

    getTotalRaised() {
        return this.investments.reduce((sum, inv) => sum + inv.amount, 0);
    }

    toJSON() {
        return {
            id: this.id,
            type: this.type,
            customName: this.customName,
            investments: this.investments.map(i => i.toJSON())
        };
    }

    static fromJSON(json) {
        const stage = new FundingStage(json.type, json.customName);
        stage.id = json.id;
        stage.investments = json.investments.map(i => Investment.fromJSON(i));
        return stage;
    }
}

/**
 * Investment - An individual investment in a round
 */
class Investment {
    constructor(investorName, type, amount) {
        this.id = generateId();
        this.investorName = investorName;
        this.type = type; // equity, isafe, ccps, convertible
        this.amount = amount; // Investment amount in INR

        // Type-specific fields
        // Equity
        this.preMoney = 0;

        // iSAFE / SAFE
        this.valuationCap = 0;
        this.discount = 0; // Percentage (e.g., 20 for 20%)
        this.hasMFN = false;

        // Convertible Note
        this.interestRate = 0; // Annual percentage
        this.maturityMonths = 24;

        // CCPS
        this.liquidationPref = 1; // 1x, 2x, etc.
        this.antiDilution = 'none'; // none, weighted-average, full-ratchet
        this.participating = false; // Participating or non-participating
    }

    get typeLabel() {
        const labels = {
            'equity': 'Equity',
            'isafe': 'iSAFE',
            'ccps': 'CCPS',
            'convertible': 'Convertible Note'
        };
        return labels[this.type] || this.type;
    }

    toJSON() {
        return {
            id: this.id,
            investorName: this.investorName,
            type: this.type,
            amount: this.amount,
            preMoney: this.preMoney,
            valuationCap: this.valuationCap,
            discount: this.discount,
            hasMFN: this.hasMFN,
            interestRate: this.interestRate,
            maturityMonths: this.maturityMonths,
            liquidationPref: this.liquidationPref,
            antiDilution: this.antiDilution,
            participating: this.participating
        };
    }

    static fromJSON(json) {
        const inv = new Investment(json.investorName, json.type, json.amount);
        inv.id = json.id;
        inv.preMoney = json.preMoney || 0;
        inv.valuationCap = json.valuationCap || 0;
        inv.discount = json.discount || 0;
        inv.hasMFN = json.hasMFN || false;
        inv.interestRate = json.interestRate || 0;
        inv.maturityMonths = json.maturityMonths || 24;
        inv.liquidationPref = json.liquidationPref || 1;
        inv.antiDilution = json.antiDilution || 'none';
        inv.participating = json.participating || false;
        return inv;
    }
}

/**
 * ESOPPool - Employee Stock Option Pool
 */
class ESOPPool {
    constructor(percentage, timing) {
        this.id = generateId();
        this.percentage = percentage; // Pool size as percentage
        this.timing = timing; // 'pre-money' or 'post-money'
    }

    toJSON() {
        return {
            id: this.id,
            percentage: this.percentage,
            timing: this.timing
        };
    }

    static fromJSON(json) {
        const esop = new ESOPPool(json.percentage, json.timing);
        esop.id = json.id;
        return esop;
    }
}

/**
 * CapTableEntry - A row in the cap table
 */
class CapTableEntry {
    constructor(name, type, shares, percentage, source = null) {
        this.name = name;
        this.type = type; // founder, investor, esop
        this.shares = shares;
        this.percentage = percentage;
        this.source = source; // Reference to original object (Founder, Investment, etc.)
    }
}

/**
 * Data Storage - LocalStorage wrapper
 */
const DataStore = {
    STORAGE_KEY: 'capflow_scenarios',

    saveScenarios(scenarios) {
        const data = scenarios.map(s => s.toJSON());
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
    },

    loadScenarios() {
        const data = localStorage.getItem(this.STORAGE_KEY);
        if (!data) return [];
        try {
            const parsed = JSON.parse(data);
            return parsed.map(s => Scenario.fromJSON(s));
        } catch (e) {
            console.error('Failed to load scenarios:', e);
            return [];
        }
    },

    exportAsJSON(scenarios) {
        const data = scenarios.map(s => s.toJSON());
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        this.downloadBlob(blob, 'capflow-export.json');
    },

    exportAsCSV(capTable, scenarioName) {
        const headers = ['Shareholder', 'Type', 'Shares', 'Ownership %'];
        const rows = capTable.map(entry => [
            entry.name,
            entry.type,
            entry.shares,
            entry.percentage.toFixed(2) + '%'
        ]);

        const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        this.downloadBlob(blob, `capflow-${scenarioName.toLowerCase().replace(/\s+/g, '-')}.csv`);
    },

    exportAsPDF(capTable, scenario) {
        // Create a printable HTML document and trigger print
        const printWindow = window.open('', '_blank');
        const html = this.generatePDFHTML(capTable, scenario);
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
        }, 500);
    },

    generatePDFHTML(capTable, scenario) {
        const totalRaised = scenario.stages.reduce((sum, stage) =>
            sum + stage.investments.reduce((s, inv) => s + inv.amount, 0), 0);

        return `
<!DOCTYPE html>
<html>
<head>
    <title>Cap Table - ${scenario.name}</title>
    <style>
        body { font-family: Arial, sans-serif; padding: 40px; color: #333; }
        h1 { color: #0099cc; border-bottom: 2px solid #0099cc; padding-bottom: 10px; }
        .summary { display: flex; gap: 40px; margin: 20px 0 30px; }
        .summary-item { }
        .summary-label { font-size: 12px; color: #666; text-transform: uppercase; }
        .summary-value { font-size: 24px; font-weight: bold; color: #0099cc; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th { background: #f5f5f5; text-align: left; padding: 12px; border-bottom: 2px solid #ddd; }
        td { padding: 12px; border-bottom: 1px solid #eee; }
        tr:hover { background: #fafafa; }
        .type-founder { color: #0099cc; }
        .type-investor { color: #00aa66; }
        .type-esop { color: #aa6600; }
        .percentage { font-weight: bold; }
        .footer { margin-top: 40px; font-size: 12px; color: #999; text-align: center; }
    </style>
</head>
<body>
    <h1>Cap Table: ${scenario.name}</h1>
    <div class="summary">
        <div class="summary-item">
            <div class="summary-label">Total Raised</div>
            <div class="summary-value">₹${formatCurrency(totalRaised)}</div>
        </div>
        <div class="summary-item">
            <div class="summary-label">Shareholders</div>
            <div class="summary-value">${capTable.length}</div>
        </div>
    </div>
    <table>
        <thead>
            <tr>
                <th>Shareholder</th>
                <th>Type</th>
                <th>Shares</th>
                <th>Ownership</th>
            </tr>
        </thead>
        <tbody>
            ${capTable.map(entry => `
                <tr>
                    <td>${entry.name}</td>
                    <td class="type-${entry.type}">${entry.type.charAt(0).toUpperCase() + entry.type.slice(1)}</td>
                    <td>${entry.shares.toLocaleString()}</td>
                    <td class="percentage">${entry.percentage.toFixed(2)}%</td>
                </tr>
            `).join('')}
        </tbody>
    </table>
    <div class="footer">
        Generated by CapFlow on ${new Date().toLocaleDateString()}
    </div>
</body>
</html>`;
    },

    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};

/**
 * Currency formatting helpers
 */
function formatCurrency(amount) {
    if (amount >= 10000000) {
        return (amount / 10000000).toFixed(2) + ' Cr';
    } else if (amount >= 100000) {
        return (amount / 100000).toFixed(2) + ' L';
    } else if (amount >= 1000) {
        return (amount / 1000).toFixed(1) + ' K';
    }
    return amount.toLocaleString();
}

function parseCurrency(str) {
    if (typeof str === 'number') return str;
    str = str.toString().trim().toUpperCase();

    // Remove ₹ symbol and commas
    str = str.replace(/[₹,]/g, '');

    // Parse Cr (Crore)
    if (str.includes('CR')) {
        return parseFloat(str.replace('CR', '').trim()) * 10000000;
    }
    // Parse L (Lakh)
    if (str.includes('L')) {
        return parseFloat(str.replace('L', '').trim()) * 100000;
    }
    // Parse K (Thousand)
    if (str.includes('K')) {
        return parseFloat(str.replace('K', '').trim()) * 1000;
    }

    return parseFloat(str) || 0;
}

/**
 * Currency Converter - Fetches live exchange rates
 */
const CurrencyConverter = {
    rate: null, // INR to USD rate
    lastFetched: null,
    fallbackRate: 0.012, // ~83 INR = 1 USD fallback

    async fetchRate() {
        try {
            // Using ExchangeRate-API Open Access (no API key needed)
            const response = await fetch('https://open.er-api.com/v6/latest/INR');
            const data = await response.json();

            if (data.result === 'success' && data.rates?.USD) {
                this.rate = data.rates.USD;
                this.lastFetched = new Date();
                console.log(`Exchange rate fetched: 1 INR = ${this.rate} USD (1 USD = ₹${(1 / this.rate).toFixed(2)})`);
                return this.rate;
            }
        } catch (error) {
            console.warn('Failed to fetch exchange rate, using fallback:', error);
        }

        // Use fallback rate
        this.rate = this.fallbackRate;
        return this.rate;
    },

    getRate() {
        return this.rate || this.fallbackRate;
    },

    inrToUsd(inrAmount) {
        return inrAmount * this.getRate();
    },

    formatUsd(amount) {
        if (amount >= 1000000000) {
            return '$' + (amount / 1000000000).toFixed(2) + 'B';
        } else if (amount >= 1000000) {
            return '$' + (amount / 1000000).toFixed(2) + 'M';
        } else if (amount >= 1000) {
            return '$' + (amount / 1000).toFixed(1) + 'K';
        }
        return '$' + amount.toFixed(0);
    },

    // Get exchange rate info for display
    getRateInfo() {
        if (!this.rate) return '';
        const usdToInr = (1 / this.rate).toFixed(2);
        return `1 USD = ₹${usdToInr}`;
    }
};

/**
 * Dual currency format - shows both INR and USD
 */
function formatCurrencyDual(amount, compact = false) {
    const inrFormatted = formatCurrency(amount);
    const usdAmount = CurrencyConverter.inrToUsd(amount);
    const usdFormatted = CurrencyConverter.formatUsd(usdAmount);

    if (compact) {
        return `₹${inrFormatted} <span class="usd-amount">(${usdFormatted})</span>`;
    }
    return `₹${inrFormatted} (${usdFormatted})`;
}

/**
 * Format just the USD equivalent
 */
function formatUsdOnly(inrAmount) {
    const usdAmount = CurrencyConverter.inrToUsd(inrAmount);
    return CurrencyConverter.formatUsd(usdAmount);
}

// Export for use in other modules
window.CapFlow = window.CapFlow || {};
window.CapFlow.Scenario = Scenario;
window.CapFlow.Founder = Founder;
window.CapFlow.FundingStage = FundingStage;
window.CapFlow.Investment = Investment;
window.CapFlow.ESOPPool = ESOPPool;
window.CapFlow.CapTableEntry = CapTableEntry;
window.CapFlow.DataStore = DataStore;
window.CapFlow.formatCurrency = formatCurrency;
window.CapFlow.parseCurrency = parseCurrency;
window.CapFlow.CurrencyConverter = CurrencyConverter;
window.CapFlow.formatCurrencyDual = formatCurrencyDual;
window.CapFlow.formatUsdOnly = formatUsdOnly;

