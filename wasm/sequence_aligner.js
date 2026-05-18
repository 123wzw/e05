var Module = typeof Module !== 'undefined' ? Module : {};

(function() {
    function parseFasta(content) {
        const lines = content.split('\n');
        const sequences = [];
        let current = { header: '', sequence: '' };
        
        for (const line of lines) {
            if (line.trim().startsWith('>')) {
                if (current.sequence) {
                    sequences.push({ ...current, length: current.sequence.length });
                }
                current = { header: line.substring(1).trim(), sequence: '' };
            } else if (line.trim()) {
                current.sequence += line.trim();
            }
        }
        
        if (current.sequence) {
            sequences.push({ ...current, length: current.sequence.length });
        }
        
        return JSON.stringify({ count: sequences.length, sequences });
    }
    
    function parseFastq(content) {
        const lines = content.split('\n');
        const sequences = [];
        let lineType = 0;
        let current = { header: '', sequence: '', quality: '' };
        
        for (const line of lines) {
            if (line.trim() === '') continue;
            
            switch (lineType) {
                case 0:
                    if (line.startsWith('@')) {
                        current.header = line.substring(1).trim();
                        lineType = 1;
                    }
                    break;
                case 1:
                    current.sequence = line.trim();
                    lineType = 2;
                    break;
                case 2:
                    lineType = 3;
                    break;
                case 3:
                    current.quality = line.trim();
                    sequences.push({ ...current, length: current.sequence.length });
                    current = { header: '', sequence: '', quality: '' };
                    lineType = 0;
                    break;
            }
        }
        
        return JSON.stringify({ count: sequences.length, sequences });
    }
    
    function needlemanWunsch(seq1, seq2) {
        const match = 1;
        const mismatch = -1;
        const gap = -2;
        
        const n = seq1.length;
        const m = seq2.length;
        
        const dp = Array(n + 1).fill(null).map(() => Array(m + 1).fill(0));
        
        for (let i = 0; i <= n; i++) {
            dp[i][0] = i * gap;
        }
        for (let j = 0; j <= m; j++) {
            dp[0][j] = j * gap;
        }
        
        for (let i = 1; i <= n; i++) {
            for (let j = 1; j <= m; j++) {
                const score = seq1[i-1] === seq2[j-1] ? match : mismatch;
                dp[i][j] = Math.max(
                    dp[i-1][j-1] + score,
                    dp[i-1][j] + gap,
                    dp[i][j-1] + gap
                );
            }
        }
        
        let align1 = '';
        let align2 = '';
        let matches = '';
        let i = n;
        let j = m;
        
        while (i > 0 || j > 0) {
            if (i > 0 && j > 0) {
                const score = seq1[i-1] === seq2[j-1] ? match : mismatch;
                if (dp[i][j] === dp[i-1][j-1] + score) {
                    align1 = seq1[i-1] + align1;
                    align2 = seq2[j-1] + align2;
                    matches = (seq1[i-1] === seq2[j-1] ? '|' : '*') + matches;
                    i--;
                    j--;
                    continue;
                }
            }
            if (i > 0 && dp[i][j] === dp[i-1][j] + gap) {
                align1 = seq1[i-1] + align1;
                align2 = '-' + align2;
                matches = ' ' + matches;
                i--;
            } else {
                align1 = '-' + align1;
                align2 = seq2[j-1] + align2;
                matches = ' ' + matches;
                j--;
            }
        }
        
        let matchCount = 0;
        for (const c of matches) {
            if (c === '|') matchCount++;
        }
        
        const identity = (matchCount / Math.max(align1.length, 1)) * 100;
        
        return JSON.stringify({
            alignment1: align1,
            alignment2: align2,
            matches: matches,
            score: dp[n][m],
            identity: identity,
            match_count: matchCount,
            gap_count: align1.length - matchCount - (matches.length - matchCount)
        });
    }
    
    function getBaseComposition(seq) {
        const counts = { A: 0, T: 0, G: 0, C: 0 };
        let total = 0;
        
        for (const c of seq.toUpperCase()) {
            if (counts.hasOwnProperty(c)) {
                counts[c]++;
                total++;
            }
        }
        
        return JSON.stringify({
            A: { count: counts.A, percent: total > 0 ? (counts.A / total) * 100 : 0 },
            T: { count: counts.T, percent: total > 0 ? (counts.T / total) * 100 : 0 },
            G: { count: counts.G, percent: total > 0 ? (counts.G / total) * 100 : 0 },
            C: { count: counts.C, percent: total > 0 ? (counts.C / total) * 100 : 0 },
            total: total
        });
    }
    
    Module.parse_fasta = function(content) {
        return parseFasta(content);
    };
    
    Module.parse_fastq = function(content) {
        return parseFastq(content);
    };
    
    Module.needleman_wunsch = function(seq1, seq2) {
        return needlemanWunsch(seq1, seq2);
    };
    
    Module.get_base_composition = function(seq) {
        return getBaseComposition(seq);
    };
    
    Module.free_memory = function(ptr) {
    };
    
    Module.HEAPU8 = { buffer: new ArrayBuffer(0) };
    
    Module.onRuntimeInitialized = function() {
        console.log('Sequence aligner module initialized');
    };
    
    setTimeout(function() {
        if (Module.onRuntimeInitialized) {
            Module.onRuntimeInitialized();
        }
    }, 100);
})();