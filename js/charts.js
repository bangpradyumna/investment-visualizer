/**
 * CapFlow - Charts & Visualizations
 * Canvas-based ownership pie chart and waterfall visualization
 */

const Charts = {
    // Color palette for shareholders
    colors: [
        '#00d4ff', // Cyan (primary accent)
        '#00ff88', // Green
        '#ff6b9d', // Pink
        '#ffd93d', // Yellow
        '#6c5ce7', // Purple
        '#fd79a8', // Soft pink
        '#00cec9', // Teal
        '#fab1a0', // Peach
        '#74b9ff', // Light blue
        '#a29bfe', // Lavender
        '#55efc4', // Mint
        '#fdcb6e', // Gold
    ],

    /**
     * Draw ownership pie chart
     */
    drawOwnershipChart(canvasId, capTable) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        // Set canvas size - ensure minimum dimensions if container is hidden
        const rect = canvas.parentElement.getBoundingClientRect();
        const width = Math.max(rect.width, 100); // Minimum width of 100px
        const height = 200;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);

        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.max(Math.min(centerX, centerY) - 20, 10); // Ensure minimum radius of 10

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        if (!capTable || capTable.length === 0) {
            // Draw empty state
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = 'rgba(143, 164, 191, 0.5)';
            ctx.font = '14px Inter';
            ctx.textAlign = 'center';
            ctx.fillText('No data', centerX, centerY);
            return;
        }

        let startAngle = -Math.PI / 2; // Start from top

        capTable.forEach((entry, index) => {
            const sliceAngle = (entry.percentage / 100) * Math.PI * 2;
            const endAngle = startAngle + sliceAngle;
            const color = this.colors[index % this.colors.length];

            // Draw slice
            ctx.beginPath();
            ctx.moveTo(centerX, centerY);
            ctx.arc(centerX, centerY, radius, startAngle, endAngle);
            ctx.closePath();

            ctx.fillStyle = color;
            ctx.fill();

            // Draw slice border
            ctx.strokeStyle = 'rgba(10, 15, 26, 0.5)';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Add glow effect for larger slices
            if (entry.percentage > 5) {
                ctx.shadowColor = color;
                ctx.shadowBlur = 10;
                ctx.fill();
                ctx.shadowBlur = 0;
            }

            startAngle = endAngle;
        });

        // Draw inner circle for donut effect
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0a0f1a';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Draw center text
        const founderPercent = capTable
            .filter(e => e.type === 'founder')
            .reduce((sum, e) => sum + e.percentage, 0);

        ctx.fillStyle = '#e8f4ff';
        ctx.font = 'bold 20px JetBrains Mono';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(founderPercent.toFixed(1) + '%', centerX, centerY - 8);

        ctx.fillStyle = '#8fa4bf';
        ctx.font = '10px Inter';
        ctx.fillText('FOUNDER STAKE', centerX, centerY + 12);
    },

    /**
     * Generate chart legend HTML
     */
    generateLegend(legendContainerId, capTable) {
        const container = document.getElementById(legendContainerId);
        if (!container) return;

        if (!capTable || capTable.length === 0) {
            container.innerHTML = '<div class="legend-empty">No shareholders</div>';
            return;
        }

        const html = capTable.map((entry, index) => {
            const color = this.colors[index % this.colors.length];
            return `
                <div class="legend-item">
                    <div class="legend-color" style="background-color: ${color}"></div>
                    <span class="legend-label">${entry.name}</span>
                    <span class="legend-value">${entry.percentage.toFixed(1)}%</span>
                </div>
            `;
        }).join('');

        container.innerHTML = html;
    },

    /**
     * Draw dilution waterfall
     */
    drawWaterfall(containerId, waterfall, scenario) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (!waterfall || waterfall.length === 0) {
            container.innerHTML = `
                <div class="waterfall-empty">
                    <p>Add funding stages to see dilution over time</p>
                </div>
            `;
            return;
        }

        const { formatCurrency } = window.CapFlow;

        // Get all unique shareholders across all stages
        const allHolders = new Set();
        waterfall.forEach(stage => {
            stage.ownership.forEach((holder, id) => {
                allHolders.add(holder.name);
            });
        });

        const html = waterfall.map((stage, index) => {
            const isFirst = index === 0;
            const dilutionText = stage.dilution ?
                `<span class="waterfall-stage-dilution">-${stage.dilution.toFixed(1)}%</span>` : '';
            const raisedText = stage.raised ?
                `<span class="waterfall-stage-raised">₹${formatCurrency(stage.raised)}</span>` : '';

            // Build the stacked bar
            const segments = [];
            let colorIndex = 0;
            stage.ownership.forEach((holder) => {
                segments.push({
                    name: holder.name,
                    percentage: holder.percentage,
                    color: this.colors[colorIndex % this.colors.length]
                });
                colorIndex++;
            });

            const segmentsHtml = segments.map(seg =>
                `<div class="waterfall-segment" 
                     style="width: ${seg.percentage}%; background-color: ${seg.color};"
                     title="${seg.name}: ${seg.percentage.toFixed(1)}%">
                </div>`
            ).join('');

            return `
                <div class="waterfall-stage">
                    <div class="waterfall-stage-header">
                        <span class="waterfall-stage-name">${stage.stage}</span>
                        <div class="waterfall-stage-meta">
                            ${raisedText}
                            ${dilutionText}
                        </div>
                    </div>
                    <div class="waterfall-bar">
                        ${segmentsHtml}
                    </div>
                    <div class="waterfall-founder-stake">
                        Founder stake: ${stage.founderTotal.toFixed(1)}%
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = html;
    },

    /**
     * Update all visualizations
     */
    updateAll(scenario) {
        const { Calculator } = window.CapFlow;

        const capTable = Calculator.calculateCapTable(scenario);
        const waterfall = Calculator.calculateDilutionWaterfall(scenario);

        this.drawOwnershipChart('ownershipChart', capTable);
        this.generateLegend('chartLegend', capTable);
        this.drawWaterfall('waterfallContainer', waterfall, scenario);

        return capTable;
    }
};

// Handle window resize
let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        if (window.CapFlow.App && window.CapFlow.App.currentScenario) {
            Charts.drawOwnershipChart('ownershipChart',
                window.CapFlow.Calculator.calculateCapTable(window.CapFlow.App.currentScenario));
        }
    }, 250);
});

// Export
window.CapFlow = window.CapFlow || {};
window.CapFlow.Charts = Charts;
