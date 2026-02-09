/**
 * CapFlow - Main Application Controller
 * Handles UI interactions, state management, and event handling
 */

const App = {
    scenarios: [],
    currentScenario: null,
    currentStageId: null,
    editingInvestmentId: null,

    /**
     * Initialize the application
     */
    init() {
        // Load saved scenarios
        this.scenarios = window.CapFlow.DataStore.loadScenarios();

        // Fetch exchange rate for USD conversion
        window.CapFlow.CurrencyConverter.fetchRate().then(() => {
            this.updateExchangeRateDisplay();
            this.renderCanvas(); // Re-render with USD amounts
            this.updateCapTable();
        });

        // Bind event handlers
        this.bindEvents();

        // Render initial state
        this.renderScenarioList();

        // Select first scenario if exists
        if (this.scenarios.length > 0) {
            this.selectScenario(this.scenarios[0].id);
        }

        console.log('CapFlow initialized');
    },

    updateExchangeRateDisplay() {
        const rateInfo = window.CapFlow.CurrencyConverter.getRateInfo();
        const rateDisplay = document.getElementById('exchangeRateDisplay');
        if (rateDisplay && rateInfo) {
            rateDisplay.textContent = rateInfo;
        }
    },

    /**
     * Bind all event handlers
     */
    bindEvents() {
        // Scenario creation
        document.getElementById('createScenarioBtn').addEventListener('click', () => this.showScenarioModal());
        document.getElementById('saveScenarioBtn').addEventListener('click', () => this.saveScenario());
        document.getElementById('addFounderBtn').addEventListener('click', () => this.addFounderRow());

        // Stage management
        document.getElementById('addStageBtn').addEventListener('click', () => this.showStageModal());
        document.getElementById('saveStageBtn').addEventListener('click', () => this.saveStage());

        // Investment modal
        document.getElementById('investmentType').addEventListener('change', (e) => this.updateInvestmentFields(e.target.value));
        document.getElementById('saveInvestorBtn').addEventListener('click', () => this.saveInvestment());

        // ESOP modal
        document.getElementById('addEsopBtn').addEventListener('click', () => this.showEsopModal());
        document.getElementById('saveEsopBtn').addEventListener('click', () => this.saveEsop());

        // Founder editing
        document.getElementById('editFoundersBtn').addEventListener('click', () => this.showEditFoundersModal());

        // Modal close handlers
        document.querySelectorAll('.modal-close, .modal-cancel, .modal-overlay').forEach(el => {
            el.addEventListener('click', (e) => {
                e.target.closest('.modal').classList.remove('show');
            });
        });

        // Tab switching
        document.querySelectorAll('.panel-tab').forEach(tab => {
            tab.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });

        // Export functionality
        document.getElementById('exportBtn').addEventListener('click', () => {
            document.getElementById('exportMenu').classList.toggle('show');
        });

        document.querySelectorAll('#exportMenu button').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.handleExport(e.target.dataset.format);
                document.getElementById('exportMenu').classList.remove('show');
            });
        });

        // Compare button
        document.getElementById('compareBtn').addEventListener('click', () => this.showCompareModal());

        // Close export menu on outside click
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.export-dropdown')) {
                document.getElementById('exportMenu').classList.remove('show');
            }
        });

        // Founder list equity total calculation
        document.getElementById('foundersList').addEventListener('input', () => this.updateFounderEquityHint());
    },

    /**
     * Switch panel tabs
     */
    switchTab(tabId) {
        document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        document.querySelector(`.panel-tab[data-tab="${tabId}"]`).classList.add('active');
        document.getElementById(`${tabId}Tab`).classList.add('active');

        // Redraw chart if needed
        if (tabId === 'chart' && this.currentScenario) {
            const capTable = window.CapFlow.Calculator.calculateCapTable(this.currentScenario);
            window.CapFlow.Charts.drawOwnershipChart('ownershipChart', capTable);
            window.CapFlow.Charts.generateLegend('chartLegend', capTable);
        }
    },

    // ========== SCENARIO MANAGEMENT ==========

    showScenarioModal(editScenario = null) {
        const modal = document.getElementById('scenarioModal');
        const nameInput = document.getElementById('scenarioName');
        const foundersList = document.getElementById('foundersList');
        const saveBtn = document.getElementById('saveScenarioBtn');

        if (editScenario) {
            modal.dataset.editId = editScenario.id;
            nameInput.value = editScenario.name;
            saveBtn.textContent = 'Update Scenario';

            // Populate founders
            foundersList.innerHTML = '';
            editScenario.founders.forEach(f => {
                this.addFounderRow(f.name, f.equityPercent);
            });
        } else {
            delete modal.dataset.editId;
            nameInput.value = '';
            saveBtn.textContent = 'Create Scenario';

            // Default 1 founder with 100%
            foundersList.innerHTML = '';
            this.addFounderRow('Founder 1', 100);
        }

        this.updateFounderEquityHint();
        modal.classList.add('show');
        nameInput.focus();
    },

    showEditFoundersModal() {
        if (!this.currentScenario) return;
        this.showScenarioModal(this.currentScenario);
    },

    addFounderRow(name = '', equity = '') {
        const foundersList = document.getElementById('foundersList');
        const row = document.createElement('div');
        row.className = 'founder-row';
        row.innerHTML = `
            <input type="text" class="founder-name" placeholder="Founder name" value="${name}">
            <input type="number" class="founder-equity" placeholder="%" min="0" max="100" value="${equity}">
            <button class="btn-remove-founder">&times;</button>
        `;

        row.querySelector('.btn-remove-founder').addEventListener('click', () => {
            row.remove();
            this.updateFounderEquityHint();
        });

        row.querySelectorAll('input').forEach(input => {
            input.addEventListener('input', () => this.updateFounderEquityHint());
        });

        foundersList.appendChild(row);
    },

    updateFounderEquityHint() {
        const equityInputs = document.querySelectorAll('#foundersList .founder-equity');
        let total = 0;
        equityInputs.forEach(input => {
            total += parseFloat(input.value) || 0;
        });

        const hint = document.getElementById('equityHint');
        hint.textContent = `Total: ${total}%`;
        hint.style.color = total === 100 ? 'var(--accent-success)' : 'var(--accent-warning)';
    },

    saveScenario() {
        try {
            const modal = document.getElementById('scenarioModal');
            const name = document.getElementById('scenarioName').value.trim();
            const founderRows = document.querySelectorAll('#foundersList .founder-row');

            console.log('saveScenario called', { name, founderRowsCount: founderRows.length });

            if (!name) {
                alert('Please enter a scenario name');
                return;
            }

            const founders = [];
            let totalEquity = 0;

            founderRows.forEach(row => {
                const founderName = row.querySelector('.founder-name').value.trim();
                const equity = parseFloat(row.querySelector('.founder-equity').value) || 0;
                console.log('Processing founder row:', { founderName, equity });

                if (founderName && equity > 0) {
                    founders.push({ name: founderName, equity: equity });
                    totalEquity += equity;
                }
            });

            console.log('Founders processed:', { founders, totalEquity });

            if (founders.length === 0) {
                alert('Please add at least one founder with equity');
                return;
            }

            if (Math.abs(totalEquity - 100) > 0.01) {
                alert(`Founder equity should total 100% (currently ${totalEquity}%)`);
                return;
            }

            const editId = modal.dataset.editId;
            let scenario;

            if (editId) {
                // Update existing scenario
                scenario = this.scenarios.find(s => s.id === editId);
                if (scenario) {
                    scenario.name = name;
                    scenario.founders = [];
                    founders.forEach(f => scenario.addFounder(f.name, f.equity));
                }
            } else {
                // Create new scenario
                scenario = new window.CapFlow.Scenario(name);
                founders.forEach(f => scenario.addFounder(f.name, f.equity));
                this.scenarios.push(scenario);
            }

            console.log('Scenario created:', scenario);

            this.saveAllScenarios();
            this.renderScenarioList();
            this.selectScenario(scenario.id);

            console.log('About to close modal');
            modal.classList.remove('show');
            console.log('Modal closed');
        } catch (error) {
            console.error('Error in saveScenario:', error);
            alert('Error saving scenario: ' + error.message);
        }
    },

    deleteScenario(scenarioId) {
        this.showConfirmModal(
            'Delete Scenario',
            'Are you sure you want to delete this scenario? This action cannot be undone.',
            () => {
                this.scenarios = this.scenarios.filter(s => s.id !== scenarioId);
                this.saveAllScenarios();
                this.renderScenarioList();

                if (this.currentScenario && this.currentScenario.id === scenarioId) {
                    this.currentScenario = null;
                    if (this.scenarios.length > 0) {
                        this.selectScenario(this.scenarios[0].id);
                    } else {
                        this.renderCanvas();
                    }
                }
            }
        );
    },

    /**
     * Show a custom confirmation modal (replacement for native confirm())
     */
    showConfirmModal(title, message, onConfirm) {
        const modal = document.getElementById('confirmModal');
        const titleEl = document.getElementById('confirmTitle');
        const messageEl = document.getElementById('confirmMessage');
        const cancelBtn = document.getElementById('confirmCancel');
        const confirmBtn = document.getElementById('confirmYes');

        if (!modal) return;

        // Set content
        titleEl.textContent = title;
        messageEl.textContent = message;

        // Show modal
        modal.classList.add('show');

        // Handle cancel
        const handleCancel = () => {
            modal.classList.remove('show');
            cleanup();
        };

        // Handle confirm
        const handleConfirm = () => {
            modal.classList.remove('show');
            cleanup();
            if (onConfirm) onConfirm();
        };

        // Cleanup listeners
        const cleanup = () => {
            cancelBtn.removeEventListener('click', handleCancel);
            confirmBtn.removeEventListener('click', handleConfirm);
        };

        // Add listeners
        cancelBtn.addEventListener('click', handleCancel);
        confirmBtn.addEventListener('click', handleConfirm);
    },

    duplicateScenario(scenarioId) {
        const original = this.scenarios.find(s => s.id === scenarioId);
        if (!original) return;

        const copy = window.CapFlow.Scenario.fromJSON(original.toJSON());
        copy.id = 'id_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
        copy.name = original.name + ' (Copy)';
        copy.createdAt = new Date().toISOString();
        copy.updatedAt = new Date().toISOString();

        this.scenarios.push(copy);
        this.saveAllScenarios();
        this.renderScenarioList();
        this.selectScenario(copy.id);
    },

    selectScenario(scenarioId) {
        this.currentScenario = this.scenarios.find(s => s.id === scenarioId);

        // Update UI
        document.querySelectorAll('.scenario-item').forEach(item => {
            item.classList.toggle('active', item.dataset.id === scenarioId);
        });

        this.renderCanvas();
        this.updateCapTable();

        // Enable/disable buttons
        document.getElementById('editFoundersBtn').style.display = this.currentScenario ? '' : 'none';
        document.getElementById('addEsopBtn').style.display = this.currentScenario ? '' : 'none';
        document.getElementById('addStageContainer').style.display = this.currentScenario ? '' : 'none';
        document.getElementById('compareBtn').disabled = this.scenarios.length < 2;
    },

    renderScenarioList() {
        const list = document.getElementById('scenarioList');

        if (this.scenarios.length === 0) {
            list.innerHTML = '<li class="scenario-empty">No scenarios yet</li>';
            return;
        }

        list.innerHTML = this.scenarios.map(scenario => `
            <li class="scenario-item ${this.currentScenario?.id === scenario.id ? 'active' : ''}" 
                data-id="${scenario.id}">
                <span class="scenario-item-name">${scenario.name}</span>
                <div class="scenario-item-actions">
                    <button class="scenario-action-btn duplicate" title="Duplicate">⧉</button>
                    <button class="scenario-action-btn delete" title="Delete">🗑</button>
                </div>
            </li>
        `).join('');

        // Bind click handlers
        list.querySelectorAll('.scenario-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.scenario-action-btn')) {
                    this.selectScenario(item.dataset.id);
                }
            });

            item.querySelector('.duplicate').addEventListener('click', (e) => {
                e.stopPropagation();
                this.duplicateScenario(item.dataset.id);
            });

            item.querySelector('.delete').addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                console.log('Delete button clicked for:', item.dataset.id);
                this.deleteScenario(item.dataset.id);
            });
        });
    },

    // ========== STAGE MANAGEMENT ==========

    showStageModal() {
        const modal = document.getElementById('stageModal');
        document.getElementById('stageType').value = 'seed';
        document.getElementById('stageName').value = '';
        modal.classList.add('show');
    },

    saveStage() {
        if (!this.currentScenario) return;

        const type = document.getElementById('stageType').value;
        const customName = document.getElementById('stageName').value.trim();

        this.currentScenario.addStage(type, customName);
        this.saveAllScenarios();
        this.renderCanvas();

        document.getElementById('stageModal').classList.remove('show');
    },

    deleteStage(stageId) {
        if (!this.currentScenario) return;
        if (!confirm('Delete this funding stage?')) return;

        this.currentScenario.removeStage(stageId);
        this.saveAllScenarios();
        this.renderCanvas();
        this.updateCapTable();
    },

    // ========== INVESTMENT MANAGEMENT ==========

    showInvestmentModal(stageId, editInvestment = null) {
        this.currentStageId = stageId;
        this.editingInvestmentId = editInvestment?.id || null;

        const modal = document.getElementById('investorModal');
        const nameInput = document.getElementById('investorName');
        const typeSelect = document.getElementById('investmentType');
        const saveBtn = document.getElementById('saveInvestorBtn');

        if (editInvestment) {
            nameInput.value = editInvestment.investorName;
            typeSelect.value = editInvestment.type;
            saveBtn.textContent = 'Update Investment';
        } else {
            nameInput.value = '';
            typeSelect.value = 'equity';
            saveBtn.textContent = 'Add Investment';
        }

        this.updateInvestmentFields(typeSelect.value, editInvestment);
        modal.classList.add('show');
        nameInput.focus();
    },

    updateInvestmentFields(type, existingInvestment = null) {
        const container = document.getElementById('investmentFields');
        const { formatCurrency } = window.CapFlow;

        let fieldsHTML = '';

        // Common amount field
        const amount = existingInvestment?.amount || '';
        fieldsHTML += `
            <div class="form-group">
                <label for="investmentAmount">Investment Amount (₹)</label>
                <input type="text" id="investmentAmount" placeholder="e.g., 1 Cr or 50 L" 
                       value="${amount ? formatCurrency(amount) : ''}">
            </div>
        `;

        switch (type) {
            case 'equity':
                const preMoney = existingInvestment?.preMoney || '';
                fieldsHTML += `
                    <div class="form-group">
                        <label for="preMoney">Pre-Money Valuation (₹)</label>
                        <input type="text" id="preMoney" placeholder="e.g., 10 Cr" 
                               value="${preMoney ? formatCurrency(preMoney) : ''}">
                    </div>
                    <p class="form-hint">Post-money = Pre-money + Investment amount</p>
                `;
                break;

            case 'isafe':
                const cap = existingInvestment?.valuationCap || '';
                const discount = existingInvestment?.discount || 20;
                const mfn = existingInvestment?.hasMFN || false;
                fieldsHTML += `
                    <div class="investment-fields-row">
                        <div class="form-group">
                            <label for="valuationCap">Valuation Cap (₹)</label>
                            <input type="text" id="valuationCap" placeholder="e.g., 10 Cr" 
                                   value="${cap ? formatCurrency(cap) : ''}">
                        </div>
                        <div class="form-group">
                            <label for="discount">Discount (%)</label>
                            <input type="number" id="discount" placeholder="20" min="0" max="50" 
                                   value="${discount}">
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-checkbox">
                            <input type="checkbox" id="hasMFN" ${mfn ? 'checked' : ''}>
                            <span>Most Favored Nation (MFN) clause</span>
                        </label>
                    </div>
                    <p class="form-hint info">💡 iSAFE converts at the lower of cap or discounted valuation in the next priced round.</p>
                `;
                break;

            case 'ccps':
                const ccpsPreMoney = existingInvestment?.preMoney || '';
                const ccpsCap = existingInvestment?.valuationCap || '';
                const ccpsDiscount = existingInvestment?.discount || 0;
                const liqPref = existingInvestment?.liquidationPref || 1;
                const antiDilution = existingInvestment?.antiDilution || 'none';
                const participation = existingInvestment?.participation || 'non-participating';
                fieldsHTML += `
                    <div class="form-group">
                        <label for="preMoney">Pre-Money Valuation (₹)</label>
                        <input type="text" id="preMoney" placeholder="e.g., 10 Cr" 
                               value="${ccpsPreMoney ? formatCurrency(ccpsPreMoney) : ''}">
                    </div>
                    <div class="investment-fields-row">
                        <div class="form-group">
                            <label for="valuationCap">Valuation Cap (₹) <span class="optional">(optional)</span></label>
                            <input type="text" id="valuationCap" placeholder="e.g., 50 Cr" 
                                   value="${ccpsCap ? formatCurrency(ccpsCap) : ''}">
                        </div>
                        <div class="form-group">
                            <label for="discount">Discount (%) <span class="optional">(optional)</span></label>
                            <input type="number" id="discount" placeholder="0" min="0" max="50" 
                                   value="${ccpsDiscount}">
                        </div>
                    </div>
                    <div class="investment-fields-row">
                        <div class="form-group">
                            <label for="liquidationPref">Liquidation Preference</label>
                            <select id="liquidationPref">
                                <option value="1" ${liqPref === 1 ? 'selected' : ''}>1x (Standard)</option>
                                <option value="1.5" ${liqPref === 1.5 ? 'selected' : ''}>1.5x</option>
                                <option value="2" ${liqPref === 2 ? 'selected' : ''}>2x</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="participation">Participation</label>
                            <select id="participation">
                                <option value="non-participating" ${participation === 'non-participating' ? 'selected' : ''}>Non-Participating</option>
                                <option value="participating" ${participation === 'participating' ? 'selected' : ''}>Participating</option>
                                <option value="capped" ${participation === 'capped' ? 'selected' : ''}>Capped Participating</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="antiDilution">Anti-Dilution Protection</label>
                        <select id="antiDilution">
                            <option value="none" ${antiDilution === 'none' ? 'selected' : ''}>None</option>
                            <option value="weighted-average" ${antiDilution === 'weighted-average' ? 'selected' : ''}>Weighted Average</option>
                            <option value="full-ratchet" ${antiDilution === 'full-ratchet' ? 'selected' : ''}>Full Ratchet</option>
                        </select>
                    </div>
                    <p class="form-hint info">💡 CCPS with cap/discount converts at the lower of pre-money or cap/discounted valuation. Standard in Indian VC deals.</p>
                `;
                break;

            case 'convertible':
                const noteCap = existingInvestment?.valuationCap || '';
                const noteDiscount = existingInvestment?.discount || 20;
                const interest = existingInvestment?.interestRate || 8;
                const maturity = existingInvestment?.maturityMonths || 24;
                fieldsHTML += `
                    <div class="investment-fields-row">
                        <div class="form-group">
                            <label for="valuationCap">Valuation Cap (₹)</label>
                            <input type="text" id="valuationCap" placeholder="e.g., 10 Cr" 
                                   value="${noteCap ? formatCurrency(noteCap) : ''}">
                        </div>
                        <div class="form-group">
                            <label for="discount">Discount (%)</label>
                            <input type="number" id="discount" placeholder="20" min="0" max="50" 
                                   value="${noteDiscount}">
                        </div>
                    </div>
                    <div class="investment-fields-row">
                        <div class="form-group">
                            <label for="interestRate">Interest Rate (% p.a.)</label>
                            <input type="number" id="interestRate" placeholder="8" min="0" max="20" step="0.5"
                                   value="${interest}">
                        </div>
                        <div class="form-group">
                            <label for="maturityMonths">Maturity (months)</label>
                            <input type="number" id="maturityMonths" placeholder="24" min="6" max="60"
                                   value="${maturity}">
                        </div>
                    </div>
                    <p class="form-hint info">💡 Principal + accrued interest converts at next priced round.</p>
                `;
                break;
        }

        container.innerHTML = fieldsHTML;

        // Add live update listeners
        container.querySelectorAll('input, select').forEach(input => {
            input.addEventListener('input', () => this.previewInvestment());
        });
    },

    previewInvestment() {
        // Could show a live preview of the cap table impact
        // For now, just validate
    },

    saveInvestment() {
        console.log('saveInvestment called', {
            currentScenario: this.currentScenario?.name,
            currentStageId: this.currentStageId
        });

        if (!this.currentScenario || !this.currentStageId) {
            console.log('saveInvestment: no scenario or stageId');
            return;
        }

        const stage = this.currentScenario.getStage(this.currentStageId);
        if (!stage) {
            console.log('saveInvestment: stage not found');
            return;
        }

        const { parseCurrency, Investment } = window.CapFlow;

        const investorName = document.getElementById('investorName').value.trim();
        const type = document.getElementById('investmentType').value;
        const amountInput = document.getElementById('investmentAmount').value;
        const amount = parseCurrency(amountInput);

        console.log('saveInvestment inputs', { investorName, type, amountInput, amount });

        if (!investorName) {
            alert('Please enter investor name');
            return;
        }

        if (!amount || amount <= 0) {
            alert('Please enter a valid investment amount');
            return;
        }

        let investment;

        if (this.editingInvestmentId) {
            investment = stage.getInvestment(this.editingInvestmentId);
            investment.investorName = investorName;
            investment.type = type;
            investment.amount = amount;
        } else {
            investment = new Investment(investorName, type, amount);
            stage.addInvestment(investment);
        }

        // Set type-specific fields
        switch (type) {
            case 'equity':
                investment.preMoney = parseCurrency(document.getElementById('preMoney').value);
                break;

            case 'isafe':
                investment.valuationCap = parseCurrency(document.getElementById('valuationCap').value);
                investment.discount = parseFloat(document.getElementById('discount').value) || 0;
                investment.hasMFN = document.getElementById('hasMFN').checked;
                break;

            case 'ccps':
                investment.preMoney = parseCurrency(document.getElementById('preMoney').value);
                investment.valuationCap = parseCurrency(document.getElementById('valuationCap')?.value);
                investment.discount = parseFloat(document.getElementById('discount')?.value) || 0;
                investment.liquidationPref = parseFloat(document.getElementById('liquidationPref').value) || 1;
                investment.participation = document.getElementById('participation')?.value || 'non-participating';
                investment.antiDilution = document.getElementById('antiDilution').value;
                break;

            case 'convertible':
                investment.valuationCap = parseCurrency(document.getElementById('valuationCap').value);
                investment.discount = parseFloat(document.getElementById('discount').value) || 0;
                investment.interestRate = parseFloat(document.getElementById('interestRate').value) || 0;
                investment.maturityMonths = parseInt(document.getElementById('maturityMonths').value) || 24;
                break;
        }

        this.saveAllScenarios();
        this.renderCanvas();
        this.updateCapTable();

        document.getElementById('investorModal').classList.remove('show');
        this.editingInvestmentId = null;
    },

    deleteInvestment(stageId, investmentId) {
        if (!this.currentScenario) return;

        const stage = this.currentScenario.getStage(stageId);
        if (!stage) return;

        stage.removeInvestment(investmentId);
        this.saveAllScenarios();
        this.renderCanvas();
        this.updateCapTable();
    },

    // ========== ESOP MANAGEMENT ==========

    showEsopModal() {
        if (!this.currentScenario) return;

        const modal = document.getElementById('esopModal');
        const percentInput = document.getElementById('esopPercentage');
        const timingSelect = document.getElementById('esopTiming');

        if (this.currentScenario.esop) {
            percentInput.value = this.currentScenario.esop.percentage;
            timingSelect.value = this.currentScenario.esop.timing;
        } else {
            percentInput.value = 10;
            timingSelect.value = 'pre-money';
        }

        modal.classList.add('show');
    },

    saveEsop() {
        if (!this.currentScenario) return;

        const percentage = parseFloat(document.getElementById('esopPercentage').value) || 0;
        const timing = document.getElementById('esopTiming').value;

        if (percentage <= 0 || percentage > 30) {
            alert('ESOP pool should be between 0% and 30%');
            return;
        }

        this.currentScenario.setEsop(percentage, timing);
        this.saveAllScenarios();
        this.renderCanvas();
        this.updateCapTable();

        document.getElementById('esopModal').classList.remove('show');
    },

    // ========== RENDERING ==========

    renderCanvas() {
        const container = document.getElementById('stagesContainer');
        const emptyState = document.getElementById('emptyState');
        const addStageContainer = document.getElementById('addStageContainer');
        const title = document.getElementById('scenarioTitle');

        if (!this.currentScenario) {
            if (emptyState) emptyState.style.display = '';
            if (addStageContainer) addStageContainer.style.display = 'none';
            title.textContent = 'Select or Create a Scenario';
            container.innerHTML = '';
            if (emptyState) container.appendChild(emptyState);
            return;
        }

        title.textContent = this.currentScenario.name;
        if (emptyState) emptyState.style.display = 'none';
        if (addStageContainer) addStageContainer.style.display = '';

        const { formatCurrency, formatCurrencyDual, formatUsdOnly } = window.CapFlow;

        if (this.currentScenario.stages.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📈</div>
                    <h3>No Funding Stages Yet</h3>
                    <p>Add your first funding stage to start modeling dilution.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.currentScenario.stages.map(stage => {
            const totalRaised = stage.getTotalRaised();
            const investorCount = stage.investments.length;

            const investorsHTML = stage.investments.length > 0 ? `
                <div class="investors-list">
                    ${stage.investments.map(inv => `
                        <div class="investor-row">
                            <div class="investor-name">${inv.investorName}</div>
                            <div class="investor-type">${inv.typeLabel}</div>
                            <div class="investor-amount">₹${formatCurrency(inv.amount)} <span class="usd-amount">${formatUsdOnly(inv.amount)}</span></div>
                            <div class="investor-equity">-</div>
                            <button class="investor-remove" 
                                    data-stage="${stage.id}" 
                                    data-investment="${inv.id}">&times;</button>
                        </div>
                    `).join('')}
                </div>
            ` : '<p style="color: var(--text-muted);">No investors yet. Add your first investor above.</p>';

            return `
                <div class="stage-card" data-stage-id="${stage.id}">
                    <div class="stage-header">
                        <div class="stage-info">
                            <span class="stage-badge">${stage.type.replace('-', ' ')}</span>
                            <span class="stage-name">${stage.displayName}</span>
                        </div>
                        <div class="stage-summary">
                            <span>💰 ₹${formatCurrency(totalRaised)} <span class="usd-amount">${formatUsdOnly(totalRaised)}</span></span>
                            <span>👥 ${investorCount} investor${investorCount !== 1 ? 's' : ''}</span>
                        </div>
                        <div class="stage-actions">
                            <button class="btn btn-ghost btn-add-investor" data-stage="${stage.id}">
                                + Add Investor
                            </button>
                            <button class="btn btn-ghost delete-stage" data-stage="${stage.id}">🗑</button>
                        </div>
                    </div>
                    <div class="stage-body">
                        ${investorsHTML}
                    </div>
                </div>
            `;
        }).join('');

        // Bind event handlers
        container.querySelectorAll('.btn-add-investor').forEach(btn => {
            btn.addEventListener('click', () => this.showInvestmentModal(btn.dataset.stage));
        });

        container.querySelectorAll('.delete-stage').forEach(btn => {
            btn.addEventListener('click', () => this.deleteStage(btn.dataset.stage));
        });

        container.querySelectorAll('.investor-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                this.deleteInvestment(btn.dataset.stage, btn.dataset.investment);
            });
        });

        container.querySelectorAll('.investor-row').forEach(row => {
            row.addEventListener('dblclick', () => {
                const stageId = row.closest('.stage-card').dataset.stageId;
                const investmentId = row.querySelector('.investor-remove').dataset.investment;
                const stage = this.currentScenario.getStage(stageId);
                const investment = stage?.getInvestment(investmentId);
                if (investment) {
                    this.showInvestmentModal(stageId, investment);
                }
            });
        });
    },

    updateCapTable() {
        const { Calculator, Charts, formatCurrency } = window.CapFlow;

        const capTable = Calculator.calculateCapTable(this.currentScenario);
        const summary = Calculator.getScenarioSummary(this.currentScenario, capTable);

        // Update summary cards (using innerHTML for USD spans)
        document.getElementById('currentValuation').innerHTML = summary.valuation;
        document.getElementById('totalRaised').innerHTML = summary.totalRaised;
        document.getElementById('founderStake').textContent = summary.founderStake;

        // Update cap table
        const tbody = document.querySelector('#capTable tbody');

        if (!capTable || capTable.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; color: var(--text-muted);">
                        No shareholders yet
                    </td>
                </tr>
            `;
        } else {
            tbody.innerHTML = capTable.map(entry => `
                <tr>
                    <td class="shareholder-name">${entry.name}</td>
                    <td class="shareholder-type">${entry.type}</td>
                    <td class="shares-value">${entry.shares.toLocaleString()}</td>
                    <td class="equity-value">${entry.percentage.toFixed(2)}%</td>
                </tr>
            `).join('');
        }

        // Update investor equity in stage cards
        this.currentScenario?.stages.forEach(stage => {
            stage.investments.forEach(inv => {
                const entry = capTable.find(e => e.source?.id === inv.id);
                if (entry) {
                    const row = document.querySelector(`.investor-remove[data-investment="${inv.id}"]`)?.closest('.investor-row');
                    if (row) {
                        row.querySelector('.investor-equity').textContent = entry.percentage.toFixed(2) + '%';
                    }
                }
            });
        });

        // Update charts
        Charts.updateAll(this.currentScenario);
    },

    // ========== EXPORT ==========

    handleExport(format) {
        if (!this.currentScenario) {
            alert('Please select a scenario to export');
            return;
        }

        const { DataStore, Calculator } = window.CapFlow;
        const capTable = Calculator.calculateCapTable(this.currentScenario);

        switch (format) {
            case 'json':
                DataStore.exportAsJSON([this.currentScenario]);
                break;
            case 'csv':
                DataStore.exportAsCSV(capTable, this.currentScenario.name);
                break;
            case 'pdf':
                DataStore.exportAsPDF(capTable, this.currentScenario);
                break;
        }
    },

    showCompareModal() {
        // TODO: Implement comparison modal
        alert('Comparison feature coming soon! Select two scenarios to compare side-by-side.');
    },

    // ========== PERSISTENCE ==========

    saveAllScenarios() {
        window.CapFlow.DataStore.saveScenarios(this.scenarios);
    }
};

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

// Export
window.CapFlow = window.CapFlow || {};
window.CapFlow.App = App;
