class MutationDataAPI {
    static MUTATION_TYPES = {
        SNV: { name: '单核苷酸变异', color: { r: 1, g: 0.3, b: 0.3 }, abbr: 'SNV' },
        INSERTION: { name: '插入', color: { r: 0.3, g: 1, b: 0.3 }, abbr: 'INS' },
        DELETION: { name: '缺失', color: { r: 0.3, g: 0.3, b: 1 }, abbr: 'DEL' },
        DUPLICATION: { name: '重复', color: { r: 1, g: 1, b: 0.3 }, abbr: 'DUP' },
        INVERSION: { name: '倒位', color: { r: 1, g: 0.3, b: 1 }, abbr: 'INV' },
        TRANSLOCATION: { name: '易位', color: { r: 0.3, g: 1, b: 1 }, abbr: 'TRA' }
    };

    static generateMutations(count = 50000, dnaLength = 1000) {
        const mutations = [];
        const types = Object.keys(this.MUTATION_TYPES);
        const typeWeights = [0.5, 0.15, 0.15, 0.08, 0.07, 0.05];
        
        for (let i = 0; i < count; i++) {
            const typeIndex = this.weightedRandom(typeWeights);
            const type = types[typeIndex];
            const position = Math.random() * dnaLength;
            const angle = Math.random() * Math.PI * 2;
            const radius = 2.5 + Math.random() * 0.5;
            
            mutations.push({
                id: i,
                type: type,
                position: position,
                x: Math.cos(angle) * radius,
                y: (position - dnaLength / 2) * 0.6,
                z: Math.sin(angle) * radius,
                significance: Math.random(),
                frequency: Math.random(),
                chromosome: Math.floor(Math.random() * 23) + 1,
                refBase: ['A', 'T', 'G', 'C'][Math.floor(Math.random() * 4)],
                altBase: ['A', 'T', 'G', 'C'][Math.floor(Math.random() * 4)]
            });
        }
        
        return mutations;
    }

    static weightedRandom(weights) {
        const total = weights.reduce((a, b) => a + b, 0);
        let random = Math.random() * total;
        
        for (let i = 0; i < weights.length; i++) {
            random -= weights[i];
            if (random <= 0) return i;
        }
        return weights.length - 1;
    }

    static async fetchMutations(count = 50000, dnaLength = 1000) {
        await new Promise(resolve => setTimeout(resolve, 500));
        return this.generateMutations(count, dnaLength);
    }

    static getMutationTypeColor(type) {
        return this.MUTATION_TYPES[type]?.color || { r: 1, g: 1, b: 1 };
    }

    static getMutationTypeName(type) {
        return this.MUTATION_TYPES[type]?.name || '未知';
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = MutationDataAPI;
}
