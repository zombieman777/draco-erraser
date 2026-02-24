document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const imageUpload = document.getElementById('imageUpload');
    const dropZone = document.getElementById('dropZone');
    const canvasWrapper = document.getElementById('canvasWrapper');
    const canvas = document.getElementById('imageCanvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    
    const toolsSection = document.getElementById('toolsSection');
    const brushSizeInput = document.getElementById('brushSize');
    const brushOpacityInput = document.getElementById('brushOpacity');
    const brushHardnessInput = document.getElementById('brushHardness');
    
    const brushSizeVal = document.getElementById('brushSizeVal');
    const brushOpacityVal = document.getElementById('brushOpacityVal');
    const brushHardnessVal = document.getElementById('brushHardnessVal');
    
    const btnUndo = document.getElementById('btnUndo');
    const btnDownload = document.getElementById('btnDownload');
    
    const brushCursor = document.getElementById('brushCursor');
    const sourceCursor = document.getElementById('sourceCursor');
    const editorArea = document.getElementById('editorArea');

    // State Variables
    let originalImage = null;
    let canvasRect = null;
    let isCloning = false;
    let isSettingSource = false;
    let hasSourcePoint = false;
    let sourceX = 0;
    let sourceY = 0;
    
    // Brush settings
    let brushSize = parseInt(brushSizeInput.value);
    let brushOpacity = parseInt(brushOpacityInput.value) / 100;
    let brushHardness = parseInt(brushHardnessInput.value) / 100;
    
    // History for Undo
    const history = [];
    const MAX_HISTORY = 10;

    // Initialize cursor UI
    updateCursorSize();

    // Event Listeners for file upload
    imageUpload.addEventListener('change', handleImageUpload);
    
    // Drag & Drop events
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            imageUpload.files = e.dataTransfer.files;
            handleImageUpload({ target: imageUpload });
        }
    });

    // Handle Image Loading
    function handleImageUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                originalImage = img;
                setupCanvas(img);
                toolsSection.classList.remove('disabled');
                btnDownload.disabled = false;
                dropZone.style.display = 'none';
                canvasWrapper.style.display = 'block';
                
                // Clear history and save initial state
                history.length = 0;
                saveHistoryState();
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }

    // Set up canvas dimensions to scale nicely but draw at native or near-native resolution
    function setupCanvas(img) {
        // Calculate dimensions to fit well in editor area
        const padding = 40;
        const availableWidth = editorArea.clientWidth - padding * 2;
        const availableHeight = editorArea.clientHeight - padding * 2;

        let scale = 1;
        if (img.width > availableWidth || img.height > availableHeight) {
            scale = Math.min(availableWidth / img.width, availableHeight / img.height);
        }

        const displayWidth = Math.floor(img.width * scale);
        const displayHeight = Math.floor(img.height * scale);

        // Set actual canvas resolution
        canvas.width = img.width;
        canvas.height = img.height;
        
        // Use CSS to scale it visually
        canvas.style.width = displayWidth + 'px';
        canvas.style.height = displayHeight + 'px';
        canvasWrapper.style.width = displayWidth + 'px';
        canvasWrapper.style.height = displayHeight + 'px';

        // Draw initial image
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        canvasRect = canvas.getBoundingClientRect();
    }

    // Window resize handler to reposition cursors and recalculate rect
    window.addEventListener('resize', () => {
        if (originalImage) {
            // Recalculate CSS scale
            setupCanvas(originalImage);
            // Restore last state
            restoreHistoryState(history.length - 1);
        }
    });

    // Control Listeners
    brushSizeInput.addEventListener('input', (e) => {
        brushSize = parseInt(e.target.value);
        brushSizeVal.textContent = brushSize + 'px';
        updateCursorSize();
    });

    brushOpacityInput.addEventListener('input', (e) => {
        brushOpacity = parseInt(e.target.value) / 100;
        brushOpacityVal.textContent = e.target.value + '%';
    });

    brushHardnessInput.addEventListener('input', (e) => {
        brushHardness = parseInt(e.target.value) / 100;
        brushHardnessVal.textContent = e.target.value + '%';
    });

    // Update custom cursor size based on display scale
    function updateCursorSize() {
        if (!originalImage) {
            brushCursor.style.width = brushSize + 'px';
            brushCursor.style.height = brushSize + 'px';
            return;
        }
        
        // Calculate display size taking CSS scaling into account
        const scaleX = canvasRect.width / canvas.width;
        const displaySize = brushSize * scaleX;
        
        brushCursor.style.width = displaySize + 'px';
        brushCursor.style.height = displaySize + 'px';
    }

    // Get mouse position relative to actual canvas resolution
    function getMousePos(e) {
        if(!canvasRect) return {x:0,y:0};
        const scaleX = canvas.width / canvasRect.width;
        const scaleY = canvas.height / canvasRect.height;
        
        return {
            x: (e.clientX - canvasRect.left) * scaleX,
            y: (e.clientY - canvasRect.top) * scaleY,
            clientX: e.clientX,
            clientY: e.clientY
        };
    }

    // Canvas Interactions
    canvas.addEventListener('mouseenter', () => {
        if (originalImage) brushCursor.style.display = 'block';
    });
    
    canvas.addEventListener('mouseleave', () => {
        brushCursor.style.display = 'none';
        isCloning = false;
    });

    canvas.addEventListener('mousemove', (e) => {
        if (!originalImage) return;

        canvasRect = canvas.getBoundingClientRect(); // ensure it's up to date
        const pos = getMousePos(e);
        
        // Move visual cursor (using client rect coordinates)
        brushCursor.style.left = (pos.clientX - canvasRect.left) + 'px';
        brushCursor.style.top = (pos.clientY - canvasRect.top) + 'px';

        // Update Alt-key status for cursor visual
        if (e.altKey && !hasSourcePoint) {
            brushCursor.style.borderColor = '#00ff00';
            brushCursor.style.borderStyle = 'dashed';
        } else {
            brushCursor.style.borderColor = '#ffffff';
            brushCursor.style.borderStyle = 'solid';
        }

        // Handle cloning
        if (isCloning && hasSourcePoint) {
            // Distance mouse moved since mousedown
            const dx = pos.x - lastMouseX;
            const dy = pos.y - lastMouseY;
            
            // Move source point relative to mouse movement
            sourceX += dx;
            sourceY += dy;

            cloneStamp(pos.x, pos.y, sourceX, sourceY);
            
            // Move visual source cursor
            updateSourceCursorVisual(sourceX, sourceY);
            
            lastMouseX = pos.x;
            lastMouseY = pos.y;
        }
    });

    canvas.addEventListener('mousedown', (e) => {
        if (!originalImage) return;
        
        const pos = getMousePos(e);

        if (e.altKey) {
            // Set source point
            sourceX = pos.x;
            sourceY = pos.y;
            hasSourcePoint = true;
            updateSourceCursorVisual(sourceX, sourceY);
            sourceCursor.style.display = 'flex';
        } else if (hasSourcePoint) {
            // Start cloning
            isCloning = true;
            lastMouseX = pos.x;
            lastMouseY = pos.y;
            
            // Capture image data before stroke starts for undo layer
            saveHistoryState();
            
            // Paint first dot
            cloneStamp(pos.x, pos.y, sourceX, sourceY);
        } else {
            alert('Please Alt+Click first to select a source point.');
        }
    });

    window.addEventListener('mouseup', () => {
        if (isCloning) {
            isCloning = false;
        }
    });

    // Track Alt Key presses globaly to update cursor styles
    window.addEventListener('keydown', (e) => {
        if (e.altKey && document.activeElement !== imageUpload) {
            brushCursor.style.borderColor = '#00ff00';
            brushCursor.style.borderStyle = 'dashed';
        }
    });
    
    window.addEventListener('keyup', (e) => {
        if (!e.altKey) {
            brushCursor.style.borderColor = '#ffffff';
            brushCursor.style.borderStyle = 'solid';
        }
    });

    let lastMouseX = 0;
    let lastMouseY = 0;

    function updateSourceCursorVisual(sx, sy) {
        if (!canvasRect) return;
        const scaleX = canvasRect.width / canvas.width;
        const scaleY = canvasRect.height / canvas.height;
        
        sourceCursor.style.left = (sx * scaleX) + 'px';
        sourceCursor.style.top = (sy * scaleY) + 'px';
    }

    // the magic function
    function cloneStamp(targetX, targetY, srcX, srcY) {
        // Create an offscreen canvas to process the brush stroke
        const brushCanvas = document.createElement('canvas');
        brushCanvas.width = brushSize;
        brushCanvas.height = brushSize;
        const bCtx = brushCanvas.getContext('2d', { willReadFrequently: true });

        // Copy source area
        // Handle out of bounds source gently
        const sX = Math.max(0, srcX - brushSize/2);
        const sY = Math.max(0, srcY - brushSize/2);
        const copyWidth = Math.min(canvas.width - sX, brushSize);
        const copyHeight = Math.min(canvas.height - sY, brushSize);
        
        // if completely out of bounds, return
        if (copyWidth <= 0 || copyHeight <= 0) return;

        // Where to place it on the brush canvas (offset if source was out of bounds on top/left)
        const bX = sX < srcX - brushSize/2 ? (srcX - brushSize/2) - sX : 0;
        const bY = sY < srcY - brushSize/2 ? (srcY - brushSize/2) - sY : 0;

        bCtx.drawImage(canvas, sX, sY, copyWidth, copyHeight, bX, bY, copyWidth, copyHeight);

        // Apply Hardness (radial gradient mask)
        // Hardness controls how big the inner solid circle is before it fades out
        // 100% = solid circle. 0% = fades from center to edge.
        bCtx.globalCompositeOperation = 'destination-in';
        
        const gradient = bCtx.createRadialGradient(
            brushSize/2, brushSize/2, brushSize/2 * brushHardness, // Inner solid area
            brushSize/2, brushSize/2, brushSize/2                  // Outer edge
        );
        
        gradient.addColorStop(0, 'rgba(0,0,0,1)');
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        
        bCtx.fillStyle = gradient;
        bCtx.beginPath();
        bCtx.arc(brushSize/2, brushSize/2, brushSize/2, 0, Math.PI * 2);
        bCtx.fill();

        // Draw onto main canvas
        ctx.globalAlpha = brushOpacity;
        ctx.drawImage(brushCanvas, targetX - brushSize/2, targetY - brushSize/2);
        ctx.globalAlpha = 1.0; // reset
    }

    // History and Undo Management
    function saveHistoryState() {
        if (!canvas.width) return;
        
        if (history.length >= MAX_HISTORY) {
            history.shift(); // Remove oldest state
        }
        
        history.push(canvas.toDataURL('image/png'));
        btnUndo.disabled = history.length <= 1;
    }

    function restoreHistoryState(index) {
        if (index < 0 || index >= history.length) return;
        
        const img = new Image();
        img.onload = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
        };
        img.src = history[index];
    }

    btnUndo.addEventListener('click', () => {
        if (history.length > 1) {
            history.pop(); // Remove current state
            restoreHistoryState(history.length - 1);
            btnUndo.disabled = history.length <= 1;
        }
    });

    btnDownload.addEventListener('click', () => {
        if (!originalImage) return;
        
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = 'watermark-removed.png';
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

});
