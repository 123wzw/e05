class DNAVisualizer {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.dnaGroup = null;
        this.baseMeshes = [];
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.isDragging = false;
        this.previousMousePosition = { x: 0, y: 0 };
        this.rotationVelocity = { x: 0, y: 0 };
        this.autoRotate = true;
        this.helixRadius = 2;
        this.baseHeight = 0.6;
        this.currentSequence = '';
        this.worker = null;
        this.isParsing = false;
        this.mutationRenderer = null;
        this.mutationTooltip = null;
        this.showMutations = true;
        
        this.baseColors = {
            'A': 0x4ade80,
            'T': 0xf87171,
            'G': 0xfbbf24,
            'C': 0x60a5fa
        };
        
        this.baseInfo = {
            'A': { name: '腺嘌呤', fullName: 'Adenine', pairs: 'T' },
            'T': { name: '胸腺嘧啶', fullName: 'Thymine', pairs: 'A' },
            'G': { name: '鸟嘌呤', fullName: 'Guanine', pairs: 'C' },
            'C': { name: '胞嘧啶', fullName: 'Cytosine', pairs: 'G' }
        };
        
        this.init();
        this.setupEventListeners();
        this.setupMutationUI();
        this.animate();
    }
    
    init() {
        const container = document.getElementById('canvasContainer');
        const width = container.clientWidth;
        const height = container.clientHeight;
        
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a1a);
        
        this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
        this.camera.position.set(0, 5, 12);
        this.camera.lookAt(0, 0, 0);
        
        this.renderer = new THREE.WebGLRenderer({ 
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance'
        });
        
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x0a0a1a, 1);
        this.renderer.shadowMap.enabled = false;
        
        container.appendChild(this.renderer.domElement);
        
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);
        
        const pointLight1 = new THREE.PointLight(0x00d4ff, 1, 100);
        pointLight1.position.set(10, 10, 10);
        this.scene.add(pointLight1);
        
        const pointLight2 = new THREE.PointLight(0x7b2cbf, 0.8, 100);
        pointLight2.position.set(-10, -10, 10);
        this.scene.add(pointLight2);
        
        this.dnaGroup = new THREE.Group();
        this.scene.add(this.dnaGroup);
        
        this.mutationRenderer = new MutationRenderer(this.scene, this.camera, this.renderer);
        
        this.createDemoDNA();
        this.setupMutationTooltip();
    }
    
    setupMutationTooltip() {
        this.mutationTooltip = document.createElement('div');
        this.mutationTooltip.className = 'mutation-tooltip hidden';
        document.getElementById('canvasContainer').appendChild(this.mutationTooltip);
    }
    
    setupMutationUI() {
        const filtersContainer = document.getElementById('mutationFilters');
        const types = Object.entries(MutationDataAPI.MUTATION_TYPES);
        
        types.forEach(([key, value]) => {
            const color = `rgb(${value.color.r * 255}, ${value.color.g * 255}, ${value.color.b * 255})`;
            const div = document.createElement('div');
            div.className = 'filter-item';
            div.innerHTML = `
                <div class="filter-color" style="background: ${color}"></div>
                <span class="filter-label">${value.name}</span>
                <span class="filter-count" data-type="${key}">0</span>
                <input type="checkbox" data-type="${key}" checked>
            `;
            filtersContainer.appendChild(div);
        });
        
        window.addEventListener('mutationStatsUpdate', (e) => {
            this.updateMutationStats(e.detail);
        });
        
        document.getElementById('showMutations').addEventListener('change', (e) => {
            this.showMutations = e.target.checked;
            this.mutationRenderer.toggleVisibility(e.target.checked);
        });
        
        document.getElementById('pointScaleSlider').addEventListener('input', (e) => {
            this.mutationRenderer.setPointScale(parseFloat(e.target.value));
        });
        
        document.getElementById('pulseSpeedSlider').addEventListener('input', (e) => {
            this.mutationRenderer.setPulseSpeed(parseFloat(e.target.value));
        });
        
        document.getElementById('glowIntensitySlider').addEventListener('input', (e) => {
            this.mutationRenderer.setGlowIntensity(parseFloat(e.target.value));
        });
        
        document.querySelectorAll('.filter-item input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                this.updateMutationFilter();
            });
        });
        
        document.getElementById('selectAllBtn').addEventListener('click', () => {
            document.querySelectorAll('.filter-item input[type="checkbox"]').forEach(cb => {
                cb.checked = true;
            });
            this.updateMutationFilter();
        });
        
        document.getElementById('clearAllBtn').addEventListener('click', () => {
            document.querySelectorAll('.filter-item input[type="checkbox"]').forEach(cb => {
                cb.checked = false;
            });
            this.updateMutationFilter();
        });
    }
    
    updateMutationFilter() {
        const activeTypes = new Set();
        document.querySelectorAll('.filter-item input[type="checkbox"]:checked').forEach(cb => {
            activeTypes.add(cb.dataset.type);
        });
        this.mutationRenderer.filterMutations(activeTypes);
    }
    
    updateMutationStats(detail) {
        const statsContainer = document.getElementById('mutationStats');
        statsContainer.innerHTML = `
            <div class="total-mutations">${this.formatNumber(detail.total)} / ${this.formatNumber(detail.totalMutations)}</div>
        `;
        
        Object.entries(detail.stats).forEach(([type, count]) => {
            const countElement = document.querySelector(`.filter-count[data-type="${type}"]`);
            if (countElement) {
                countElement.textContent = this.formatNumber(count);
            }
        });
    }
    
    initWorker() {
        if (typeof Worker !== 'undefined') {
            try {
                this.worker = new Worker('fileParserWorker.js');
                
                this.worker.onmessage = (e) => {
                    const { type, progress, loaded, total, result, error } = e.data;
                    
                    switch (type) {
                        case 'progress':
                            this.updateProgress(progress, loaded, total);
                            break;
                        case 'complete':
                            this.handleParseComplete(result);
                            break;
                        case 'error':
                            this.handleParseError(error);
                            break;
                    }
                };
                
                this.worker.onerror = (error) => {
                    console.error('Worker error:', error);
                    this.handleParseError('文件解析错误');
                };
            } catch (e) {
                console.warn('Web Worker 初始化失败，将使用主线程解析:', e);
                this.worker = null;
            }
        }
    }
    
    updateProgress(progress, loaded, total) {
        const fileInfo = document.getElementById('fileInfo');
        const loadedMB = (loaded / (1024 * 1024)).toFixed(2);
        const totalMB = (total / (1024 * 1024)).toFixed(2);
        
        fileInfo.innerHTML = `
            <h3>正在解析...</h3>
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${progress}%"></div>
            </div>
            <p class="progress-text">${progress}% (${loadedMB}MB / ${totalMB}MB)</p>
        `;
        fileInfo.classList.remove('hidden');
    }
    
    handleParseComplete(result) {
        this.isParsing = false;
        const fileInfo = document.getElementById('fileInfo');
        
        fileInfo.innerHTML = `
            <h3>${this.currentFileName || '已解析完成'}</h3>
            <p>序列数量: ${result.count}</p>
            <p>总碱基数: ${this.formatNumber(result.totalBases || 0)}</p>
        `;
        
        this.displaySequenceInfo(result);
        
        if (result.sequences && result.sequences.length > 0) {
            this.currentSequence = result.sequences[0].sequence;
            this.createDNAHelix(this.currentSequence);
        }
    }
    
    handleParseError(error) {
        this.isParsing = false;
        const fileInfo = document.getElementById('fileInfo');
        fileInfo.innerHTML = `
            <h3 style="color: #f87171;">解析失败</h3>
            <p>${error}</p>
        `;
        fileInfo.classList.remove('hidden');
    }
    
    formatNumber(num) {
        if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
        if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
        if (num >= 1e3) return (num / 1e3).toFixed(2) + 'K';
        return num.toString();
    }
    
    createDemoDNA() {
        const demoSeq = 'ATCGATCGATCGATCGATCG';
        this.createDNAHelix(demoSeq);
    }
    
    createDNAHelix(sequence) {
        while (this.dnaGroup.children.length > 0) {
            const child = this.dnaGroup.children[0];
            if (child.geometry) child.geometry.dispose();
            if (child.material) child.material.dispose();
            this.dnaGroup.remove(child);
        }
        this.baseMeshes = [];
        
        const basePairCount = Math.min(sequence.length, 200);
        const turns = basePairCount / 10;
        
        const backboneMaterial1 = new THREE.MeshPhongMaterial({
            color: 0x00d4ff,
            emissive: 0x003344,
            shininess: 100
        });
        
        const backboneMaterial2 = new THREE.MeshPhongMaterial({
            color: 0x7b2cbf,
            emissive: 0x2a0a40,
            shininess: 100
        });
        
        const backboneGeometry = new THREE.SphereGeometry(0.15, 16, 16);
        
        for (let i = 0; i < basePairCount; i++) {
            const angle = (i / basePairCount) * Math.PI * 2 * turns;
            const y = (i - basePairCount / 2) * this.baseHeight;
            
            const x1 = Math.cos(angle) * this.helixRadius;
            const z1 = Math.sin(angle) * this.helixRadius;
            
            const backbone1 = new THREE.Mesh(backboneGeometry, backboneMaterial1);
            backbone1.position.set(x1, y, z1);
            this.dnaGroup.add(backbone1);
            
            const x2 = Math.cos(angle + Math.PI) * this.helixRadius;
            const z2 = Math.sin(angle + Math.PI) * this.helixRadius;
            
            const backbone2 = new THREE.Mesh(backboneGeometry, backboneMaterial2);
            backbone2.position.set(x2, y, z2);
            this.dnaGroup.add(backbone2);
            
            const base = sequence[i % sequence.length].toUpperCase();
            const complement = this.getComplement(base);
            
            this.createBasePair(x1, y, z1, x2, y, z2, base, complement, i);
        }
    }
    
    getComplement(base) {
        const complements = { 'A': 'T', 'T': 'A', 'G': 'C', 'C': 'G' };
        return complements[base] || 'A';
    }
    
    createBasePair(x1, y1, z1, x2, y2, z2, base1, base2, index) {
        const baseGeometry1 = new THREE.SphereGeometry(0.35, 32, 32);
        const baseGeometry2 = new THREE.SphereGeometry(0.35, 32, 32);
        
        const material1 = new THREE.MeshPhongMaterial({
            color: this.baseColors[base1] || 0xffffff,
            emissive: new THREE.Color(this.baseColors[base1] || 0xffffff).multiplyScalar(0.3),
            shininess: 80
        });
        
        const material2 = new THREE.MeshPhongMaterial({
            color: this.baseColors[base2] || 0xffffff,
            emissive: new THREE.Color(this.baseColors[base2] || 0xffffff).multiplyScalar(0.3),
            shininess: 80
        });
        
        const baseMesh1 = new THREE.Mesh(baseGeometry1, material1);
        baseMesh1.position.set(x1 * 0.7, y1, z1 * 0.7);
        baseMesh1.userData = { base: base1, index, type: 'base' };
        this.dnaGroup.add(baseMesh1);
        this.baseMeshes.push(baseMesh1);
        
        const baseMesh2 = new THREE.Mesh(baseGeometry2, material2);
        baseMesh2.position.set(x2 * 0.7, y2, z2 * 0.7);
        baseMesh2.userData = { base: base2, index, type: 'base' };
        this.dnaGroup.add(baseMesh2);
        this.baseMeshes.push(baseMesh2);
        
        const bondGeometry = new THREE.CylinderGeometry(0.06, 0.06, 
            Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(z2 - z1, 2)) * 0.4, 8);
        const bondMaterial = new THREE.MeshPhongMaterial({
            color: 0x888888,
            transparent: true,
            opacity: 0.6
        });
        
        const bond = new THREE.Mesh(bondGeometry, bondMaterial);
        const midX = (x1 + x2) * 0.35;
        const midZ = (z1 + z2) * 0.35;
        bond.position.set(midX, y1, midZ);
        bond.lookAt(x1 * 0.7, y1, z1 * 0.7);
        bond.rotateX(Math.PI / 2);
        this.dnaGroup.add(bond);
    }
    
    setupEventListeners() {
        const container = document.getElementById('canvasContainer');
        
        container.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.previousMousePosition = { x: e.clientX, y: e.clientY };
        });
        
        container.addEventListener('mousemove', (e) => {
            if (this.isDragging) {
                const deltaX = e.clientX - this.previousMousePosition.x;
                const deltaY = e.clientY - this.previousMousePosition.y;
                
                this.dnaGroup.rotation.y += deltaX * 0.01;
                this.dnaGroup.rotation.x += deltaY * 0.01;
                
                this.rotationVelocity = { x: deltaY * 0.002, y: deltaX * 0.002 };
                this.previousMousePosition = { x: e.clientX, y: e.clientY };
            }
            
            const rect = container.getBoundingClientRect();
            this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            
            this.checkMutationHover(e);
        });
        
        container.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        
        container.addEventListener('mouseleave', () => {
            this.isDragging = false;
            this.mutationTooltip.classList.add('hidden');
        });
        
        container.addEventListener('click', (e) => {
            this.handleClick(e);
        });
        
        container.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.camera.position.z += e.deltaY * 0.005;
            this.camera.position.z = Math.max(5, Math.min(30, this.camera.position.z));
        }, { passive: false });
        
        window.addEventListener('resize', () => {
            const width = container.clientWidth;
            const height = container.clientHeight;
            
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            
            this.renderer.setSize(width, height);
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        });
        
        document.getElementById('fileInput').addEventListener('change', (e) => {
            this.handleFileUpload(e);
        });
        
        document.getElementById('alignBtn').addEventListener('click', () => {
            this.performAlignment();
        });
        
        document.getElementById('radiusSlider').addEventListener('input', (e) => {
            this.helixRadius = parseFloat(e.target.value);
            if (this.currentSequence) {
                this.createDNAHelix(this.currentSequence);
            }
        });
        
        document.getElementById('heightSlider').addEventListener('input', (e) => {
            this.baseHeight = parseFloat(e.target.value);
            if (this.currentSequence) {
                this.createDNAHelix(this.currentSequence);
            }
        });
        
        document.getElementById('autoRotate').addEventListener('change', (e) => {
            this.autoRotate = e.target.checked;
        });
    }
    
    checkMutationHover(e) {
        if (!this.showMutations) return;
        
        const hoveredMutation = this.mutationRenderer.checkHover(this.mouse, this.camera);
        
        if (hoveredMutation) {
            this.mutationRenderer.highlightMutation(hoveredMutation);
            this.showMutationTooltip(hoveredMutation, e);
        } else {
            this.mutationRenderer.highlightMutation(null);
            this.mutationTooltip.classList.add('hidden');
        }
    }
    
    showMutationTooltip(mutation, e) {
        const container = document.getElementById('canvasContainer');
        const rect = container.getBoundingClientRect();
        const color = MutationDataAPI.getMutationTypeColor(mutation.type);
        const rgbColor = `rgb(${color.r * 255}, ${color.g * 255}, ${color.b * 255})`;
        const typeInfo = MutationDataAPI.MUTATION_TYPES[mutation.type];
        
        this.mutationTooltip.innerHTML = `
            <h4>突变位点 #${mutation.id}</h4>
            <div class="mutation-type" style="background: ${rgbColor}; color: #000;">${typeInfo?.abbr || mutation.type}</div>
            <p><strong>类型:</strong> ${typeInfo?.name || mutation.type}</p>
            <p><strong>位置:</strong> 第 ${Math.round(mutation.position)} 位</p>
            <p><strong>染色体:</strong> ${mutation.chromosome}</p>
            <p><strong>${mutation.refBase} → ${mutation.altBase}</strong></p>
            <p><strong>显著性:</strong> ${(mutation.significance * 100).toFixed(1)}%</p>
        `;
        
        let x = e.clientX - rect.left + 15;
        let y = e.clientY - rect.top + 15;
        
        if (x + 270 > rect.width) x = x - 285;
        if (y + 200 > rect.height) y = y - 215;
        
        this.mutationTooltip.style.left = x + 'px';
        this.mutationTooltip.style.top = y + 'px';
        this.mutationTooltip.classList.remove('hidden');
    }
    
    handleClick(e) {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(this.baseMeshes);
        
        const tooltip = document.getElementById('tooltip');
        
        if (intersects.length > 0) {
            const object = intersects[0].object;
            const baseData = object.userData;
            
            if (baseData.type === 'base') {
                const info = this.baseInfo[baseData.base] || { name: '未知', fullName: 'Unknown' };
                
                tooltip.innerHTML = `
                    <h4>碱基信息</h4>
                    <div class="base-name base-${baseData.base}">${baseData.base}</div>
                    <p><strong>${info.name}</strong> (${info.fullName})</p>
                    <p>位置: 第 ${baseData.index + 1} 位</p>
                    <p>配对: ${info.pairs || 'N/A'}</p>
                `;
                
                tooltip.style.left = (e.offsetX + 15) + 'px';
                tooltip.style.top = (e.offsetY + 15) + 'px';
                tooltip.classList.remove('hidden');
            }
        } else {
            tooltip.classList.add('hidden');
        }
    }
    
    handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        this.currentFileName = file.name;
        
        if (this.isParsing) {
            alert('正在解析文件，请稍候...');
            return;
        }
        
        this.isParsing = true;
        
        if (!this.worker) {
            this.initWorker();
        }
        
        if (this.worker && file.size > 5 * 1024 * 1024) {
            this.worker.postMessage({
                file: file,
                chunkSize: 1024 * 1024,
                action: 'parse'
            });
        } else {
            this.parseFileInMainThread(file);
        }
    }
    
    parseFileInMainThread(file) {
        const reader = new FileReader();
        
        reader.onprogress = (e) => {
            if (e.lengthComputable) {
                const progress = Math.round((e.loaded / e.total) * 100);
                this.updateProgress(progress, e.loaded, e.total);
            }
        };
        
        reader.onload = (event) => {
            const content = event.target.result;
            const result = this.parseFasta(content);
            this.handleParseComplete(result);
        };
        
        reader.onerror = () => {
            this.handleParseError('读取文件失败');
        };
        
        reader.readAsText(file);
    }
    
    parseFasta(content) {
        const lines = content.split('\n');
        const sequences = [];
        let current = { header: '', sequence: '' };
        const counts = { A: 0, T: 0, G: 0, C: 0, N: 0 };
        let totalBases = 0;
        
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            
            if (trimmed.startsWith('>')) {
                if (current.sequence) {
                    sequences.push({ ...current, length: current.sequence.length });
                }
                current = { header: trimmed.substring(1).trim(), sequence: '' };
            } else {
                current.sequence += trimmed;
                
                for (const c of trimmed.toUpperCase()) {
                    if (counts.hasOwnProperty(c)) {
                        counts[c]++;
                    } else if (c !== 'N') {
                        counts.N++;
                    }
                    totalBases++;
                }
            }
        }
        
        if (current.sequence) {
            sequences.push({ ...current, length: current.sequence.length });
        }
        
        return {
            count: sequences.length,
            sequences: sequences,
            composition: {
                A: { count: counts.A, percent: totalBases > 0 ? (counts.A / totalBases) * 100 : 0 },
                T: { count: counts.T, percent: totalBases > 0 ? (counts.T / totalBases) * 100 : 0 },
                G: { count: counts.G, percent: totalBases > 0 ? (counts.G / totalBases) * 100 : 0 },
                C: { count: counts.C, percent: totalBases > 0 ? (counts.C / totalBases) * 100 : 0 },
                N: { count: counts.N, percent: totalBases > 0 ? (counts.N / totalBases) * 100 : 0 },
                total: totalBases
            },
            totalBases: totalBases
        };
    }
    
    displaySequenceInfo(result) {
        const seqInfo = document.getElementById('sequenceInfo');
        
        if (result.sequences && result.sequences.length > 0) {
            const seq = result.sequences[0];
            const composition = result.composition || this.calculateComposition(seq.sequence);
            
            seqInfo.innerHTML = `
                <div class="seq-stats">
                    <div class="stat-item">
                        <span class="stat-label">序列长度</span>
                        <span class="stat-value">${this.formatNumber(seq.length)}</span>
                    </div>
                    <div class="stat-item">
                        <span class="stat-label">GC含量</span>
                        <span class="stat-value">${((composition.G.percent + composition.C.percent) || 0).toFixed(1)}%</span>
                    </div>
                </div>
                <div class="base-composition">
                    ${['A', 'T', 'G', 'C'].map(base => `
                        <div class="base-row">
                            <span class="base-label base-${base}">${base}</span>
                            <div class="base-bar">
                                <div class="base-fill" style="width: ${composition[base].percent}%; background: ${this.getHexColor(this.baseColors[base])}"></div>
                            </div>
                            <span class="base-percent">${composition[base].percent.toFixed(1)}%</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }
    }
    
    getHexColor(color) {
        return '#' + color.toString(16).padStart(6, '0');
    }
    
    calculateComposition(sequence) {
        const counts = { A: 0, T: 0, G: 0, C: 0 };
        let total = 0;
        
        for (const c of sequence.toUpperCase()) {
            if (counts.hasOwnProperty(c)) {
                counts[c]++;
                total++;
            }
        }
        
        return {
            A: { count: counts.A, percent: total > 0 ? (counts.A / total) * 100 : 0 },
            T: { count: counts.T, percent: total > 0 ? (counts.T / total) * 100 : 0 },
            G: { count: counts.G, percent: total > 0 ? (counts.G / total) * 100 : 0 },
            C: { count: counts.C, percent: total > 0 ? (counts.C / total) * 100 : 0 },
            total
        };
    }
    
    performAlignment() {
        const seq1 = document.getElementById('seq1').value.trim().toUpperCase();
        const seq2 = document.getElementById('seq2').value.trim().toUpperCase();
        
        if (!seq1 || !seq2) {
            alert('请输入两条序列进行比对');
            return;
        }
        
        let result;
        
        if (typeof Module !== 'undefined' && Module.needleman_wunsch) {
            const ptr = Module.needleman_wunsch(seq1, seq2);
            result = JSON.parse(UTF8ToString(ptr));
            Module.free_memory(ptr);
        } else {
            result = this.simpleAlign(seq1, seq2);
        }
        
        const resultDiv = document.getElementById('alignResult');
        resultDiv.innerHTML = `
            <h4>比对结果</h4>
            <pre>
${result.alignment1}
${result.matches}
${result.alignment2}

得分: ${result.score}
一致性: ${result.identity.toFixed(1)}%
匹配数: ${result.match_count}
            </pre>
        `;
        resultDiv.classList.remove('hidden');
    }
    
    simpleAlign(seq1, seq2) {
        let matches = '';
        for (let i = 0; i < Math.max(seq1.length, seq2.length); i++) {
            if (i >= seq1.length || i >= seq2.length) {
                matches += ' ';
            } else if (seq1[i] === seq2[i]) {
                matches += '|';
            } else {
                matches += '*';
            }
        }
        
        const matchCount = (matches.match(/\|/g) || []).length;
        const identity = (matchCount / matches.length) * 100;
        
        return {
            alignment1: seq1,
            alignment2: seq2,
            matches,
            score: matchCount - (matches.length - matchCount),
            identity,
            match_count: matchCount
        };
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        const time = performance.now() * 0.001;
        this.mutationRenderer.update(time);
        
        if (this.autoRotate && !this.isDragging) {
            this.dnaGroup.rotation.y += 0.003;
        }
        
        if (!this.isDragging && (Math.abs(this.rotationVelocity.y) > 0.001 || Math.abs(this.rotationVelocity.x) > 0.001)) {
            this.dnaGroup.rotation.y += this.rotationVelocity.y;
            this.dnaGroup.rotation.x += this.rotationVelocity.x;
            this.rotationVelocity.x *= 0.95;
            this.rotationVelocity.y *= 0.95;
        }
        
        this.renderer.render(this.scene, this.camera);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new DNAVisualizer();
});

function UTF8ToString(ptr) {
    if (typeof Module === 'undefined') return '{}';
    
    let str = '';
    const heap = new Uint8Array(Module.HEAPU8.buffer);
    
    while (heap[ptr] !== 0) {
        str += String.fromCharCode(heap[ptr]);
        ptr++;
    }
    
    return str;
}
