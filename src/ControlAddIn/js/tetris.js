var TetrisGame = (function () {
    'use strict';

    // ===================== CONSTANTS =====================
    var COLS = 10;
    var ROWS = 20;
    var BLOCK = 28;

    var COLORS = [
        '#1a1a2e', // 0 = empty
        '#00d4ff', // 1 = I  - cyan
        '#ffd700', // 2 = O  - yellow
        '#b44dff', // 3 = T  - purple
        '#00ff88', // 4 = S  - green
        '#ff4444', // 5 = Z  - red
        '#4488ff', // 6 = J  - blue
        '#ff8800'  // 7 = L  - orange
    ];

    // Tetromino definitions: each type has an array of rotation states
    // Shapes use 1 for filled, 0 for empty. Color index = piece type + 1
    var PIECES = [
        { // 0: I
            shapes: [
                [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
                [[0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]],
                [[0, 0, 0, 0], [0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0]],
                [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]]
            ]
        },
        { // 1: O
            shapes: [
                [[1, 1], [1, 1]]
            ]
        },
        { // 2: T
            shapes: [
                [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
                [[0, 1, 0], [0, 1, 1], [0, 1, 0]],
                [[0, 0, 0], [1, 1, 1], [0, 1, 0]],
                [[0, 1, 0], [1, 1, 0], [0, 1, 0]]
            ]
        },
        { // 3: S
            shapes: [
                [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
                [[0, 1, 0], [0, 1, 1], [0, 0, 1]],
                [[0, 0, 0], [0, 1, 1], [1, 1, 0]],
                [[1, 0, 0], [1, 1, 0], [0, 1, 0]]
            ]
        },
        { // 4: Z
            shapes: [
                [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
                [[0, 0, 1], [0, 1, 1], [0, 1, 0]],
                [[0, 0, 0], [1, 1, 0], [0, 1, 1]],
                [[0, 1, 0], [1, 1, 0], [1, 0, 0]]
            ]
        },
        { // 5: J
            shapes: [
                [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
                [[0, 1, 1], [0, 1, 0], [0, 1, 0]],
                [[0, 0, 0], [1, 1, 1], [0, 0, 1]],
                [[0, 1, 0], [0, 1, 0], [1, 1, 0]]
            ]
        },
        { // 6: L
            shapes: [
                [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
                [[0, 1, 0], [0, 1, 0], [0, 1, 1]],
                [[0, 0, 0], [1, 1, 1], [1, 0, 0]],
                [[1, 1, 0], [0, 1, 0], [0, 1, 0]]
            ]
        }
    ];

    // ===================== STATE =====================
    var gameArea, canvas, ctx, nextCanvas, nextCtx;
    var scoreEl, linesEl, levelEl, highScoreListEl, messageEl;
    var board, current, next, bag;
    var score, lines, level;
    var isGameOver, isPaused, isStarted;
    var dropInterval, lastDrop, animId;
    var highScores;

    // ===================== UI CREATION =====================
    function createUI(parentEl) {
        parentEl.innerHTML = [
            '<div id="tetris-container">',
            '  <div id="tetris-header">\uD83C\uDFAE TETRIS</div>',
            '  <div id="tetris-main">',
            '    <div id="tetris-board-wrap">',
            '      <canvas id="tetris-board" width="' + (COLS * BLOCK) + '" height="' + (ROWS * BLOCK) + '"></canvas>',
            '      <div id="tetris-message"></div>',
            '    </div>',
            '    <div id="tetris-sidebar">',
            '      <div class="tetris-panel">',
            '        <div class="tetris-panel-title">NEXT</div>',
            '        <canvas id="tetris-next" width="' + (4 * BLOCK) + '" height="' + (4 * BLOCK) + '"></canvas>',
            '      </div>',
            '      <div class="tetris-panel">',
            '        <div class="tetris-stat"><span>SCORE</span><span id="tetris-score">0</span></div>',
            '        <div class="tetris-stat"><span>LINES</span><span id="tetris-lines">0</span></div>',
            '        <div class="tetris-stat"><span>LEVEL</span><span id="tetris-level">1</span></div>',
            '      </div>',
            '      <div class="tetris-panel">',
            '        <div class="tetris-panel-title">HIGH SCORES</div>',
            '        <div id="tetris-highscores"></div>',
            '      </div>',
            '      <div class="tetris-panel tetris-controls">',
            '        <div class="tetris-panel-title">CONTROLS</div>',
            '        <div>\u2190 \u2192 Move</div>',
            '        <div>\u2191 Rotate</div>',
            '        <div>\u2193 Soft Drop</div>',
            '        <div>Space Hard Drop</div>',
            '        <div>P Pause</div>',
            '      </div>',
            '    </div>',
            '  </div>',
            '</div>'
        ].join('\n');

        gameArea = document.getElementById('tetris-container');
        canvas = document.getElementById('tetris-board');
        ctx = canvas.getContext('2d');
        nextCanvas = document.getElementById('tetris-next');
        nextCtx = nextCanvas.getContext('2d');
        scoreEl = document.getElementById('tetris-score');
        linesEl = document.getElementById('tetris-lines');
        levelEl = document.getElementById('tetris-level');
        highScoreListEl = document.getElementById('tetris-highscores');
        messageEl = document.getElementById('tetris-message');

        highScores = [];
        isStarted = false;
        isGameOver = false;

        gameArea.setAttribute('tabindex', '0');
        gameArea.addEventListener('keydown', handleKey);
        gameArea.addEventListener('click', function () { gameArea.focus(); });
        gameArea.focus();

        showMessage('Click here and press\nSPACE to start\nor use New Game button');
        drawEmptyBoard();
        drawEmptyNext();
    }

    // ===================== INPUT =====================
    function handleKey(e) {
        if (!isStarted && e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            startNewGame();
            return;
        }

        if (isGameOver && e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            startNewGame();
            return;
        }

        if (!isStarted || isGameOver) return;

        var handled = true;

        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            togglePause();
        } else if (!isPaused) {
            switch (e.key) {
                case 'ArrowLeft': movePiece(-1, 0); break;
                case 'ArrowRight': movePiece(1, 0); break;
                case 'ArrowDown': softDrop(); break;
                case 'ArrowUp': rotatePiece(); break;
                case ' ': hardDrop(); break;
                default: handled = false;
            }
        } else {
            handled = false;
        }

        if (handled) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    // ===================== MESSAGES =====================
    function showMessage(text) {
        messageEl.textContent = text;
        messageEl.style.display = 'flex';
    }

    function hideMessage() {
        messageEl.style.display = 'none';
    }

    // ===================== BOARD =====================
    function createBoard() {
        board = [];
        for (var r = 0; r < ROWS; r++) {
            board[r] = [];
            for (var c = 0; c < COLS; c++) {
                board[r][c] = 0;
            }
        }
    }

    // ===================== 7-BAG RANDOMIZER =====================
    function fillBag() {
        bag = [0, 1, 2, 3, 4, 5, 6];
        for (var i = bag.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = bag[i];
            bag[i] = bag[j];
            bag[j] = tmp;
        }
    }

    function getNextPiece() {
        if (!bag || bag.length === 0) fillBag();
        var type = bag.pop();
        var shape = PIECES[type].shapes[0];
        return {
            type: type,
            rotation: 0,
            x: Math.floor((COLS - shape[0].length) / 2),
            y: 0
        };
    }

    function getShape(piece) {
        var p = PIECES[piece.type];
        return p.shapes[piece.rotation % p.shapes.length];
    }

    // ===================== COLLISION =====================
    function isValidPosition(type, x, y, rotation) {
        var shapes = PIECES[type].shapes;
        var shape = shapes[rotation % shapes.length];
        for (var r = 0; r < shape.length; r++) {
            for (var c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                var newX = x + c;
                var newY = y + r;
                if (newX < 0 || newX >= COLS) return false;
                if (newY >= ROWS) return false;
                if (newY >= 0 && board[newY][newX]) return false;
            }
        }
        return true;
    }

    // ===================== MOVEMENT =====================
    function movePiece(dx, dy) {
        if (isValidPosition(current.type, current.x + dx, current.y + dy, current.rotation)) {
            current.x += dx;
            current.y += dy;
            draw();
            return true;
        }
        return false;
    }

    function rotatePiece() {
        var newRotation = (current.rotation + 1) % PIECES[current.type].shapes.length;
        if (isValidPosition(current.type, current.x, current.y, newRotation)) {
            current.rotation = newRotation;
            draw();
            return;
        }
        var kicks = [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];
        for (var i = 0; i < kicks.length; i++) {
            if (isValidPosition(current.type, current.x + kicks[i][0], current.y + kicks[i][1], newRotation)) {
                current.x += kicks[i][0];
                current.y += kicks[i][1];
                current.rotation = newRotation;
                draw();
                return;
            }
        }
    }

    function softDrop() {
        if (movePiece(0, 1)) {
            score += 1;
            updateScore();
        }
    }

    function hardDrop() {
        var dropped = 0;
        while (isValidPosition(current.type, current.x, current.y + 1, current.rotation)) {
            current.y++;
            dropped++;
        }
        score += dropped * 2;
        updateScore();
        lockPiece();
    }

    function getGhostY() {
        var ghostY = current.y;
        while (isValidPosition(current.type, current.x, ghostY + 1, current.rotation)) {
            ghostY++;
        }
        return ghostY;
    }

    // ===================== LOCK & CLEAR =====================
    function lockPiece() {
        var shape = getShape(current);
        var colorIndex = current.type + 1;

        for (var r = 0; r < shape.length; r++) {
            for (var c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                var y = current.y + r;
                var x = current.x + c;
                if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
                    board[y][x] = colorIndex;
                }
            }
        }

        clearLines();
        spawnPiece();
    }

    function clearLines() {
        var cleared = 0;
        for (var r = ROWS - 1; r >= 0; r--) {
            var full = true;
            for (var c = 0; c < COLS; c++) {
                if (!board[r][c]) { full = false; break; }
            }
            if (full) {
                board.splice(r, 1);
                var emptyRow = [];
                for (var c2 = 0; c2 < COLS; c2++) emptyRow.push(0);
                board.unshift(emptyRow);
                cleared++;
                r++;
            }
        }

        if (cleared > 0) {
            var points = [0, 100, 300, 500, 800];
            score += (points[cleared] || 800) * level;
            lines += cleared;
            level = Math.floor(lines / 10) + 1;
            dropInterval = Math.max(80, 1000 - (level - 1) * 85);
            updateScore();
        }
    }

    function spawnPiece() {
        current = next;
        next = getNextPiece();

        if (!isValidPosition(current.type, current.x, current.y, current.rotation)) {
            gameOverHandler();
        }

        drawNext();
    }

    // ===================== GAME FLOW =====================
    function startNewGame() {
        createBoard();
        bag = null;
        score = 0;
        lines = 0;
        level = 1;
        dropInterval = 1000;
        isGameOver = false;
        isPaused = false;
        isStarted = true;

        current = getNextPiece();
        next = getNextPiece();

        hideMessage();
        updateScore();
        drawNext();
        draw();

        lastDrop = performance.now();
        if (animId) cancelAnimationFrame(animId);
        animId = requestAnimationFrame(gameLoop);

        gameArea.focus();
    }

    function gameOverHandler() {
        isGameOver = true;
        if (animId) cancelAnimationFrame(animId);

        draw();
        showMessage('GAME OVER\n\nScore: ' + score + '\nLines: ' + lines + '\nLevel: ' + level + '\n\nPress SPACE to restart');

        try {
            Microsoft.Dynamics.NAV.InvokeExtensibilityMethod('OnGameOver', [score, lines, level]);
        } catch (e) { }
    }

    function togglePause() {
        isPaused = !isPaused;
        if (isPaused) {
            showMessage('PAUSED\n\nPress P to resume');
        } else {
            hideMessage();
            lastDrop = performance.now();
        }
    }

    function updateScore() {
        scoreEl.textContent = score;
        linesEl.textContent = lines;
        levelEl.textContent = level;
    }

    // ===================== GAME LOOP =====================
    function gameLoop(timestamp) {
        if (isGameOver) return;
        if (isPaused) {
            animId = requestAnimationFrame(gameLoop);
            return;
        }

        if (timestamp - lastDrop > dropInterval) {
            if (!movePiece(0, 1)) {
                lockPiece();
            }
            lastDrop = timestamp;
        }

        draw();
        animId = requestAnimationFrame(gameLoop);
    }

    // ===================== DRAWING =====================
    function drawBlock(context, x, y, colorIndex) {
        if (y < 0) return;
        var px = x * BLOCK;
        var py = y * BLOCK;

        context.fillStyle = COLORS[colorIndex];
        context.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK - 2);

        // Highlight (top-left)
        context.fillStyle = 'rgba(255,255,255,0.18)';
        context.fillRect(px + 1, py + 1, BLOCK - 2, 3);
        context.fillRect(px + 1, py + 1, 3, BLOCK - 2);

        // Shadow (bottom-right)
        context.fillStyle = 'rgba(0,0,0,0.25)';
        context.fillRect(px + BLOCK - 3, py + 1, 2, BLOCK - 2);
        context.fillRect(px + 1, py + BLOCK - 3, BLOCK - 2, 2);
    }

    function drawGrid() {
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 0.5;
        var x, y;
        for (x = 0; x <= COLS; x++) {
            ctx.beginPath();
            ctx.moveTo(x * BLOCK, 0);
            ctx.lineTo(x * BLOCK, ROWS * BLOCK);
            ctx.stroke();
        }
        for (y = 0; y <= ROWS; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y * BLOCK);
            ctx.lineTo(COLS * BLOCK, y * BLOCK);
            ctx.stroke();
        }
    }

    function drawEmptyBoard() {
        ctx.fillStyle = COLORS[0];
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawGrid();
    }

    function drawEmptyNext() {
        nextCtx.fillStyle = COLORS[0];
        nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    }

    function draw() {
        // Background
        ctx.fillStyle = COLORS[0];
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Locked blocks on board
        var r, c;
        for (r = 0; r < ROWS; r++) {
            for (c = 0; c < COLS; c++) {
                if (board[r][c]) {
                    drawBlock(ctx, c, r, board[r][c]);
                }
            }
        }

        if (current) {
            var shape = getShape(current);
            var colorIndex = current.type + 1;

            // Ghost piece
            var ghostY = getGhostY();
            if (ghostY !== current.y) {
                ctx.globalAlpha = 0.2;
                for (r = 0; r < shape.length; r++) {
                    for (c = 0; c < shape[r].length; c++) {
                        if (shape[r][c]) {
                            drawBlock(ctx, current.x + c, ghostY + r, colorIndex);
                        }
                    }
                }
                ctx.globalAlpha = 1.0;
            }

            // Current piece
            for (r = 0; r < shape.length; r++) {
                for (c = 0; c < shape[r].length; c++) {
                    if (shape[r][c]) {
                        drawBlock(ctx, current.x + c, current.y + r, colorIndex);
                    }
                }
            }
        }

        drawGrid();
    }

    function drawNext() {
        nextCtx.fillStyle = COLORS[0];
        nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

        if (!next) return;

        var shape = PIECES[next.type].shapes[0];
        var colorIndex = next.type + 1;
        var offsetX = Math.floor((4 - shape[0].length) / 2);
        var offsetY = Math.floor((4 - shape.length) / 2);

        for (var r = 0; r < shape.length; r++) {
            for (var c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    drawBlock(nextCtx, offsetX + c, offsetY + r, colorIndex);
                }
            }
        }
    }

    // ===================== HIGH SCORES =====================
    function renderHighScores() {
        if (!highScoreListEl) return;
        if (!highScores || highScores.length === 0) {
            highScoreListEl.innerHTML = '<div class="tetris-no-scores">No scores yet</div>';
            return;
        }
        var html = '';
        var count = Math.min(highScores.length, 5);
        for (var i = 0; i < count; i++) {
            html += '<div class="tetris-hs-row">' +
                '<span class="tetris-hs-rank">' + (i + 1) + '.</span>' +
                '<span class="tetris-hs-name">' + escapeHtml(highScores[i].name || '') + '</span>' +
                '<span class="tetris-hs-score">' + (highScores[i].score || 0) + '</span>' +
                '</div>';
        }
        highScoreListEl.innerHTML = html;
    }

    function escapeHtml(str) {
        var div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ===================== PUBLIC API =====================
    return {
        init: createUI,
        startGame: startNewGame,
        loadHighScores: function (json) {
            try { highScores = JSON.parse(json); } catch (e) { highScores = []; }
            renderHighScores();
        }
    };
})();

// BC Control Add-in callable functions
function StartGame() {
    TetrisGame.startGame();
}

function LoadHighScores(highScoresJson) {
    TetrisGame.loadHighScores(highScoresJson);
}
