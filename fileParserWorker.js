self.onmessage = function(e) {
    const { file, chunkSize, action } = e.data;
    
    if (action === 'parse') {
        parseFileInChunks(file, chunkSize);
    }
};

function parseFileInChunks(file, chunkSize = 1024 * 1024) {
    const fileSize = file.size;
    let offset = 0;
    let content = '';
    let lastPartialLine = '';
    
    const reader = new FileReader();
    
    function readNextChunk() {
        const remaining = fileSize - offset;
        const currentChunkSize = Math.min(chunkSize, remaining);
        const blob = file.slice(offset, offset + currentChunkSize);
        
        reader.onload = function(e) {
            let chunkContent = e.target.result;
            
            if (lastPartialLine) {
                chunkContent = lastPartialLine + chunkContent;
                lastPartialLine = '';
            }
            
            const lines = chunkContent.split('\n');
            const lastLine = lines[lines.length - 1];
            
            if (offset + currentChunkSize < fileSize && !chunkContent.endsWith('\n')) {
                lastPartialLine = lastLine;
                lines.pop();
            }
            
            content += lines.join('\n') + '\n';
            offset += currentChunkSize;
            
            const progress = Math.round((offset / fileSize) * 100);
            self.postMessage({
                type: 'progress',
                progress: progress,
                loaded: offset,
                total: fileSize
            });
            
            if (offset < fileSize) {
                setTimeout(readNextChunk, 0);
            } else {
                const result = parseContent(content, file.name);
                self.postMessage({
                    type: 'complete',
                    result: result
                });
            }
        };
        
        reader.onerror = function() {
            self.postMessage({
                type: 'error',
                error: '读取文件时出错'
            });
        };
        
        reader.readAsText(blob);
    }
    
    readNextChunk();
}

function parseContent(content, filename) {
    const filenameLower = filename.toLowerCase();
    
    if (filenameLower.endsWith('.fasta') || filenameLower.endsWith('.fa')) {
        return parseFasta(content);
    } else if (filenameLower.endsWith('.fastq') || filenameLower.endsWith('.fq')) {
        return parseFastq(content);
    } else {
        return parseFasta(content);
    }
}

function parseFasta(content) {
    const lines = content.split('\n');
    const sequences = [];
    let current = { header: '', sequence: '' };
    let baseCounts = { A: 0, T: 0, G: 0, C: 0, N: 0, other: 0 };
    let totalBases = 0;
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        if (line.startsWith('>')) {
            if (current.sequence) {
                sequences.push({
                    ...current,
                    length: current.sequence.length
                });
            }
            current = { header: line.substring(1).trim(), sequence: '' };
        } else {
            current.sequence += line;
            
            for (const c of line.toUpperCase()) {
                if (baseCounts.hasOwnProperty(c)) {
                    baseCounts[c]++;
                } else if (c === 'N') {
                    baseCounts.N++;
                } else {
                    baseCounts.other++;
                }
                totalBases++;
            }
        }
    }
    
    if (current.sequence) {
        sequences.push({
            ...current,
            length: current.sequence.length
        });
    }
    
    return {
        count: sequences.length,
        sequences: sequences,
        composition: calculateComposition(baseCounts, totalBases),
        totalBases: totalBases
    };
}

function parseFastq(content) {
    const lines = content.split('\n');
    const sequences = [];
    let lineType = 0;
    let current = { header: '', sequence: '', quality: '' };
    let baseCounts = { A: 0, T: 0, G: 0, C: 0, N: 0, other: 0 };
    let totalBases = 0;
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        switch (lineType) {
            case 0:
                if (line.startsWith('@')) {
                    current.header = line.substring(1).trim();
                    lineType = 1;
                }
                break;
            case 1:
                current.sequence = line;
                
                for (const c of line.toUpperCase()) {
                    if (baseCounts.hasOwnProperty(c)) {
                        baseCounts[c]++;
                    } else if (c === 'N') {
                        baseCounts.N++;
                    } else {
                        baseCounts.other++;
                    }
                    totalBases++;
                }
                
                lineType = 2;
                break;
            case 2:
                lineType = 3;
                break;
            case 3:
                current.quality = line;
                sequences.push({
                    ...current,
                    length: current.sequence.length
                });
                current = { header: '', sequence: '', quality: '' };
                lineType = 0;
                break;
        }
    }
    
    return {
        count: sequences.length,
        sequences: sequences,
        composition: calculateComposition(baseCounts, totalBases),
        totalBases: totalBases
    };
}

function calculateComposition(counts, total) {
    return {
        A: { count: counts.A, percent: total > 0 ? (counts.A / total) * 100 : 0 },
        T: { count: counts.T, percent: total > 0 ? (counts.T / total) * 100 : 0 },
        G: { count: counts.G, percent: total > 0 ? (counts.G / total) * 100 : 0 },
        C: { count: counts.C, percent: total > 0 ? (counts.C / total) * 100 : 0 },
        N: { count: counts.N, percent: total > 0 ? (counts.N / total) * 100 : 0 },
        total: total
    };
}
