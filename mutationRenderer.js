class MutationRenderer {
    constructor(scene, camera, renderer) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.mutations = [];
        this.mutationPoints = null;
        this.highlightedPoints = null;
        this.activeFilters = new Set(Object.keys(MutationDataAPI.MUTATION_TYPES));
        this.isVisible = true;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.hoveredMutation = null;
        
        this.init();
    }

    init() {
        this.loadMutations(50000);
    }

    async loadMutations(count = 50000) {
        this.mutations = await MutationDataAPI.fetchMutations(count, 200);
        this.createMutationPoints();
        this.updateStats();
    }

    createMutationPoints() {
        if (this.mutationPoints) {
            this.scene.remove(this.mutationPoints);
            this.mutationPoints.geometry.dispose();
            this.mutationPoints.material.dispose();
        }

        const geometry = new THREE.BufferGeometry();
        const count = this.mutations.length;

        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const phaseOffsets = new Float32Array(count);
        const typeIndices = new Float32Array(count);

        const typeIndexMap = {};
        Object.keys(MutationDataAPI.MUTATION_TYPES).forEach((type, index) => {
            typeIndexMap[type] = index;
        });

        for (let i = 0; i < count; i++) {
            const mutation = this.mutations[i];
            const color = MutationDataAPI.getMutationTypeColor(mutation.type);

            positions[i * 3] = mutation.x;
            positions[i * 3 + 1] = mutation.y;
            positions[i * 3 + 2] = mutation.z;

            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;

            sizes[i] = 0.5 + mutation.significance * 1.5;
            phaseOffsets[i] = Math.random() * Math.PI * 2;
            typeIndices[i] = typeIndexMap[mutation.type] || 0;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('phaseOffset', new THREE.BufferAttribute(phaseOffsets, 1));
        geometry.setAttribute('typeIndex', new THREE.BufferAttribute(typeIndices, 1));

        const material = new THREE.ShaderMaterial({
            uniforms: MutationShaders.createUniforms(),
            vertexShader: MutationShaders.vertexShader,
            fragmentShader: MutationShaders.fragmentShader,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: true
        });

        this.mutationPoints = new THREE.Points(geometry, material);
        this.scene.add(this.mutationPoints);
    }

    filterMutations(activeTypes) {
        this.activeFilters = activeTypes;
        
        if (!this.mutationPoints) return;

        const visible = new Float32Array(this.mutations.length);
        
        for (let i = 0; i < this.mutations.length; i++) {
            visible[i] = activeTypes.has(this.mutations[i].type) ? 1.0 : 0.0;
        }

        this.mutationPoints.geometry.setAttribute('visible', new THREE.BufferAttribute(visible, 1));
        
        this.updateStats();
    }

    updateStats() {
        const stats = {};
        Object.keys(MutationDataAPI.MUTATION_TYPES).forEach(type => {
            stats[type] = 0;
        });

        const filtered = this.mutations.filter(m => this.activeFilters.has(m.type));
        filtered.forEach(m => {
            stats[m.type]++;
        });

        const event = new CustomEvent('mutationStatsUpdate', { 
            detail: { 
                stats, 
                total: filtered.length,
                totalMutations: this.mutations.length
            } 
        });
        window.dispatchEvent(event);
    }

    update(time) {
        if (this.mutationPoints && this.isVisible) {
            this.mutationPoints.material.uniforms.time.value = time;
        }
        if (this.highlightedPoints) {
            this.highlightedPoints.material.uniforms.time.value = time;
        }
    }

    checkHover(mouse, camera) {
        if (!this.mutationPoints || !this.isVisible) return null;

        this.raycaster.setFromCamera(mouse, camera);
        const intersects = this.raycaster.intersectObject(this.mutationPoints);

        if (intersects.length > 0) {
            const index = intersects[0].index;
            const mutation = this.mutations[index];
            
            if (mutation && this.activeFilters.has(mutation.type)) {
                return mutation;
            }
        }
        return null;
    }

    highlightMutation(mutation) {
        if (this.highlightedPoints) {
            this.scene.remove(this.highlightedPoints);
            this.highlightedPoints.geometry.dispose();
            this.highlightedPoints.material.dispose();
        }

        if (!mutation) return;

        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array([mutation.x, mutation.y, mutation.z]);
        const colors = new Float32Array([1, 1, 1]);
        const sizes = new Float32Array([2.0]);
        const phaseOffsets = new Float32Array([0]);

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('phaseOffset', new THREE.BufferAttribute(phaseOffsets, 1));

        const material = new THREE.ShaderMaterial({
            uniforms: MutationShaders.createHighlightUniforms(),
            vertexShader: MutationShaders.highlightVertexShader,
            fragmentShader: MutationShaders.highlightFragmentShader,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.highlightedPoints = new THREE.Points(geometry, material);
        this.scene.add(this.highlightedPoints);

        this.hoveredMutation = mutation;
    }

    toggleVisibility(visible) {
        this.isVisible = visible;
        if (this.mutationPoints) {
            this.mutationPoints.visible = visible;
        }
    }

    setPointScale(scale) {
        if (this.mutationPoints) {
            this.mutationPoints.material.uniforms.pointScale.value = scale;
        }
    }

    setPulseSpeed(speed) {
        if (this.mutationPoints) {
            this.mutationPoints.material.uniforms.pulseSpeed.value = speed;
        }
    }

    setPulseIntensity(intensity) {
        if (this.mutationPoints) {
            this.mutationPoints.material.uniforms.pulseIntensity.value = intensity;
        }
    }

    setGlowIntensity(intensity) {
        if (this.mutationPoints) {
            this.mutationPoints.material.uniforms.glowIntensity.value = intensity;
        }
    }

    dispose() {
        if (this.mutationPoints) {
            this.scene.remove(this.mutationPoints);
            this.mutationPoints.geometry.dispose();
            this.mutationPoints.material.dispose();
        }
        if (this.highlightedPoints) {
            this.scene.remove(this.highlightedPoints);
            this.highlightedPoints.geometry.dispose();
            this.highlightedPoints.material.dispose();
        }
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = MutationRenderer;
}
