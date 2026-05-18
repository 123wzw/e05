const MutationShaders = {
    vertexShader: `
        attribute float size;
        attribute vec3 customColor;
        attribute float phaseOffset;
        attribute float typeIndex;
        
        varying vec3 vColor;
        varying float vPhase;
        varying float vType;
        
        uniform float time;
        uniform float pointScale;
        uniform float pulseSpeed;
        uniform float pulseIntensity;
        
        void main() {
            vColor = customColor;
            vPhase = phaseOffset;
            vType = typeIndex;
            
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            
            float pulse = sin(time * pulseSpeed + phaseOffset) * 0.5 + 0.5;
            float pointSize = size * pointScale * (1.0 + pulse * pulseIntensity);
            
            gl_PointSize = pointSize * (300.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
        }
    `,

    fragmentShader: `
        varying vec3 vColor;
        varying float vPhase;
        varying float vType;
        
        uniform float time;
        uniform float glowIntensity;
        uniform float innerRadius;
        uniform float outerRadius;
        
        void main() {
            vec2 center = gl_PointCoord - vec2(0.5);
            float dist = length(center);
            
            if (dist > 0.5) discard;
            
            float pulse = sin(time * 2.0 + vPhase) * 0.3 + 0.7;
            
            float glow = 1.0 - smoothstep(innerRadius, outerRadius, dist);
            float core = 1.0 - smoothstep(0.0, innerRadius, dist);
            
            vec3 glowColor = vColor * glow * glowIntensity * pulse;
            vec3 coreColor = vColor * core * pulse;
            
            float alpha = (glow + core) * pulse;
            
            gl_FragColor = vec4(glowColor + coreColor, alpha);
        }
    `,

    createUniforms() {
        return {
            time: { value: 0 },
            pointScale: { value: 1.0 },
            pulseSpeed: { value: 3.0 },
            pulseIntensity: { value: 0.5 },
            glowIntensity: { value: 1.5 },
            innerRadius: { value: 0.2 },
            outerRadius: { value: 0.5 }
        };
    },

    highlightVertexShader: `
        attribute float size;
        attribute vec3 customColor;
        attribute float phaseOffset;
        
        varying vec3 vColor;
        varying float vPhase;
        
        uniform float time;
        uniform float pointScale;
        uniform float pulseSpeed;
        uniform float pulseIntensity;
        
        void main() {
            vColor = customColor;
            vPhase = phaseOffset;
            
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            
            float pulse = sin(time * pulseSpeed + phaseOffset) * 0.5 + 0.5;
            float pointSize = size * pointScale * (1.0 + pulse * pulseIntensity);
            
            gl_PointSize = pointSize * (400.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
        }
    `,

    highlightFragmentShader: `
        varying vec3 vColor;
        varying float vPhase;
        
        uniform float time;
        uniform float glowIntensity;
        uniform float innerRadius;
        uniform float outerRadius;
        
        void main() {
            vec2 center = gl_PointCoord - vec2(0.5);
            float dist = length(center);
            
            if (dist > 0.5) discard;
            
            float pulse = sin(time * 4.0 + vPhase) * 0.5 + 0.5;
            
            float glow = 1.0 - smoothstep(innerRadius, outerRadius, dist);
            float core = 1.0 - smoothstep(0.0, innerRadius, dist);
            
            vec3 glowColor = vColor * glow * glowIntensity * pulse * 2.0;
            vec3 coreColor = vec3(1.0, 1.0, 1.0) * core * pulse;
            
            float alpha = (glow + core) * pulse * 1.5;
            
            gl_FragColor = vec4(glowColor + coreColor, alpha);
        }
    `,

    createHighlightUniforms() {
        return {
            time: { value: 0 },
            pointScale: { value: 1.5 },
            pulseSpeed: { value: 5.0 },
            pulseIntensity: { value: 0.8 },
            glowIntensity: { value: 2.0 },
            innerRadius: { value: 0.15 },
            outerRadius: { value: 0.6 }
        };
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = MutationShaders;
}
