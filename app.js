class ImageEditor {
    constructor() {
        this.mainCanvas = document.getElementById('main-canvas');
        this.selectionCanvas = document.getElementById('selection-canvas');
        this.mainCtx = this.mainCanvas.getContext('2d');
        this.selectionCtx = this.selectionCanvas.getContext('2d');
        
        this.currentTool = 'lasso';
        this.isDrawing = false;
        this.selectionMask = null;
        this.originalImage = null;
        this.currentImage = null;
        this.tolerance = 30;
        this.mode = 'add';
        this.currentColor = '#ff0000';
        this.lastMousePos = { x: 0, y: 0 };
        this.lassoPath = [];
        
        this.initializeEventListeners();
        this.updateStatus('Ready - Load an image to begin');
    }

    initializeEventListeners() {
        // Tool buttons
        document.getElementById('lasso-tool').addEventListener('click', () => this.setTool('lasso'));
        document.getElementById('eyedropper-tool').addEventListener('click', () => this.setTool('eyedropper'));
        document.getElementById('fill-tool').addEventListener('click', () => this.setTool('fill'));

        // Settings
        document.getElementById('tolerance').addEventListener('input', (e) => {
            this.tolerance = parseInt(e.target.value);
            document.getElementById('tolerance-value').textContent = this.tolerance;
        });

        document.getElementById('mode').addEventListener('change', (e) => {
            this.mode = e.target.value;
        });

        // Color picker
        document.getElementById('color-picker').addEventListener('change', (e) => {
            this.currentColor = e.target.value;
            document.getElementById('current-color').style.background = this.currentColor;
        });

        // Action buttons
        document.getElementById('load-image').addEventListener('click', () => {
            document.getElementById('image-input').click();
        });

        document.getElementById('image-input').addEventListener('change', (e) => {
            this.loadImage(e.target.files[0]);
        });

        document.getElementById('clear-selection').addEventListener('click', () => {
            this.clearSelection();
        });

        document.getElementById('download-image').addEventListener('click', () => {
            this.downloadImage();
        });

        // Canvas events
        this.mainCanvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.mainCanvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.mainCanvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.mainCanvas.addEventListener('mouseleave', (e) => this.handleMouseUp(e));

        // Initialize color display
        document.getElementById('current-color').style.background = this.currentColor;
    }

    setTool(tool) {
        this.currentTool = tool;
        document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`${tool}-tool`).classList.add('active');
        
        if (tool === 'eyedropper') {
            this.mainCanvas.classList.add('eyedropper');
        } else {
            this.mainCanvas.classList.remove('eyedropper');
        }
        
        this.updateStatus(`Tool: ${tool.charAt(0).toUpperCase() + tool.slice(1)}`);
    }

    loadImage(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                this.originalImage = img;
                this.currentImage = img;
                this.resizeCanvas();
                this.drawImage();
                this.clearSelection();
                this.updateStatus('Image loaded successfully');
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    resizeCanvas() {
        if (!this.originalImage) return;

        const maxWidth = window.innerWidth - 100;
        const maxHeight = window.innerHeight - 300;
        const scale = Math.min(
            maxWidth / this.originalImage.width,
            maxHeight / this.originalImage.height,
            1
        );

        this.mainCanvas.width = this.originalImage.width * scale;
        this.mainCanvas.height = this.originalImage.height * scale;
        this.selectionCanvas.width = this.mainCanvas.width;
        this.selectionCanvas.height = this.mainCanvas.height;

        this.mainCanvas.style.width = this.mainCanvas.width + 'px';
        this.mainCanvas.style.height = this.mainCanvas.height + 'px';
        this.selectionCanvas.style.width = this.selectionCanvas.width + 'px';
        this.selectionCanvas.style.height = this.selectionCanvas.height + 'px';
    }

    drawImage() {
        if (!this.currentImage) return;
        this.mainCtx.clearRect(0, 0, this.mainCanvas.width, this.mainCanvas.height);
        this.mainCtx.drawImage(this.currentImage, 0, 0, this.mainCanvas.width, this.mainCanvas.height);
    }

    getMousePos(e) {
        const rect = this.mainCanvas.getBoundingClientRect();
        return {
            x: Math.floor((e.clientX - rect.left) * (this.mainCanvas.width / rect.width)),
            y: Math.floor((e.clientY - rect.top) * (this.mainCanvas.height / rect.height))
        };
    }

    handleMouseDown(e) {
        if (!this.currentImage) return;

        const pos = this.getMousePos(e);
        this.lastMousePos = pos;
        this.isDrawing = true;

        if (this.currentTool === 'lasso') {
            this.lassoPath = [pos];
            this.performMagicLasso(pos);
        } else if (this.currentTool === 'eyedropper') {
            this.pickColor(pos);
        } else if (this.currentTool === 'fill') {
            this.fillSelection();
        }
    }

    handleMouseMove(e) {
        if (!this.currentImage || !this.isDrawing) return;

        const pos = this.getMousePos(e);

        if (this.currentTool === 'lasso' && this.isDrawing) {
            // Fine-tune selection by dragging
            const dx = pos.x - this.lastMousePos.x;
            const dy = pos.y - this.lastMousePos.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance > 2) {
                this.lassoPath.push(pos);
                this.performMagicLasso(pos);
                this.lastMousePos = pos;
            }
        }
    }

    handleMouseUp(e) {
        this.isDrawing = false;
        if (this.currentTool === 'lasso') {
            this.lassoPath = [];
        }
    }

    performMagicLasso(startPos) {
        if (!this.currentImage) return;

        // Get image data at click point
        const imageData = this.mainCtx.getImageData(0, 0, this.mainCanvas.width, this.mainCanvas.height);
        const clickedColor = this.getPixelColor(imageData, startPos.x, startPos.y);
        
        // Initialize selection mask if needed
        if (!this.selectionMask) {
            this.selectionMask = new Array(this.mainCanvas.width * this.mainCanvas.height).fill(false);
        }

        // Flood fill algorithm
        const visited = new Set();
        const stack = [startPos];
        const newSelection = new Set();

        while (stack.length > 0) {
            const { x, y } = stack.pop();
            const key = `${x},${y}`;

            if (visited.has(key)) continue;
            if (x < 0 || x >= this.mainCanvas.width || y < 0 || y >= this.mainCanvas.height) continue;

            visited.add(key);
            const pixelColor = this.getPixelColor(imageData, x, y);

            if (this.colorsMatch(clickedColor, pixelColor, this.tolerance)) {
                const index = y * this.mainCanvas.width + x;
                newSelection.add(index);

                // Add neighbors to stack
                stack.push({ x: x + 1, y });
                stack.push({ x: x - 1, y });
                stack.push({ x, y: y + 1 });
                stack.push({ x, y: y - 1 });
            }
        }

        // Update selection mask based on mode
        if (this.mode === 'add') {
            newSelection.forEach(index => {
                this.selectionMask[index] = true;
            });
        } else {
            newSelection.forEach(index => {
                this.selectionMask[index] = false;
            });
        }

        this.updateSelectionDisplay();
    }

    getPixelColor(imageData, x, y) {
        const index = (y * imageData.width + x) * 4;
        return {
            r: imageData.data[index],
            g: imageData.data[index + 1],
            b: imageData.data[index + 2],
            a: imageData.data[index + 3]
        };
    }

    colorsMatch(color1, color2, tolerance) {
        const dr = Math.abs(color1.r - color2.r);
        const dg = Math.abs(color1.g - color2.g);
        const db = Math.abs(color1.b - color2.b);
        return (dr + dg + db) / 3 <= tolerance;
    }

    updateSelectionDisplay() {
        if (!this.selectionMask) return;

        this.selectionCtx.clearRect(0, 0, this.selectionCanvas.width, this.selectionCanvas.height);
        const imageData = this.selectionCtx.createImageData(this.selectionCanvas.width, this.selectionCanvas.height);

        for (let i = 0; i < this.selectionMask.length; i++) {
            if (this.selectionMask[i]) {
                const index = i * 4;
                imageData.data[index] = 0;      // R
                imageData.data[index + 1] = 162; // G
                imageData.data[index + 2] = 255; // B
                imageData.data[index + 3] = 100; // A (semi-transparent)
            }
        }

        this.selectionCtx.putImageData(imageData, 0, 0);
    }

    pickColor(pos) {
        if (!this.currentImage) return;

        const imageData = this.mainCtx.getImageData(0, 0, this.mainCanvas.width, this.mainCanvas.height);
        const color = this.getPixelColor(imageData, pos.x, pos.y);
        const hex = this.rgbToHex(color.r, color.g, color.b);
        
        this.currentColor = hex;
        document.getElementById('color-picker').value = hex;
        document.getElementById('current-color').style.background = hex;
        this.updateStatus(`Color picked: ${hex}`);
    }

    fillSelection() {
        if (!this.selectionMask || !this.currentImage) return;

        const imageData = this.mainCtx.getImageData(0, 0, this.mainCanvas.width, this.mainCanvas.height);
        const rgb = this.hexToRgb(this.currentColor);

        if (!rgb) return;

        let filledPixels = 0;
        for (let i = 0; i < this.selectionMask.length; i++) {
            if (this.selectionMask[i]) {
                const index = i * 4;
                imageData.data[index] = rgb.r;     // R
                imageData.data[index + 1] = rgb.g;  // G
                imageData.data[index + 2] = rgb.b;  // B
                imageData.data[index + 3] = 255;    // A
                filledPixels++;
            }
        }

        this.mainCtx.putImageData(imageData, 0, 0);

        // Update current image
        const img = new Image();
        img.onload = () => {
            this.currentImage = img;
        };
        img.src = this.mainCanvas.toDataURL();

        this.updateStatus(`Filled ${filledPixels} pixels with ${this.currentColor}`);
    }

    clearSelection() {
        this.selectionMask = null;
        this.selectionCtx.clearRect(0, 0, this.selectionCanvas.width, this.selectionCanvas.height);
        this.updateStatus('Selection cleared');
    }

    downloadImage() {
        if (!this.currentImage) {
            alert('Please load an image first');
            return;
        }

        const link = document.createElement('a');
        link.download = 'embroidery-edited.png';
        link.href = this.mainCanvas.toDataURL();
        link.click();
        this.updateStatus('Image downloaded');
    }

    updateStatus(message) {
        document.getElementById('status').textContent = message;
    }

    rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(x => {
            const hex = x.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        }).join('');
    }

    hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }
}

// Initialize the editor when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new ImageEditor();
});
