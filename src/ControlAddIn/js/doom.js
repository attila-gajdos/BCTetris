var DoomGame = (function () {
    'use strict';

    // ==================== CONSTANTS ====================
    var SCREEN_W = 640;
    var SCREEN_H = 400;
    var FOV = Math.PI / 3;
    var HALF_FOV = FOV / 2;
    var MAP_SIZE = 16;
    var MINIMAP_SCALE = 7;
    var MINIMAP_SIZE = MAP_SIZE * MINIMAP_SCALE;

    var MOVE_SPEED = 0.05;
    var ROT_SPEED = 0.035;
    var PLAYER_RADIUS = 0.2;
    var PLAYER_MAX_HP = 100;

    var ENEMY_MAX_HP = 30;
    var PLAYER_DAMAGE = 18;
    var ENEMY_DAMAGE = 5;
    var ENEMY_SHOOT_COOLDOWN = 1800;
    var ENEMY_SIGHT_RANGE = 10;
    var ENEMY_SPEED = 0.018;

    // Map: 0=empty, 1=red wall, 2=blue wall, 3=green wall, 4=brown wall
    var MAP = [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 2, 2, 0, 3, 3, 3, 0, 2, 2, 0, 3, 3, 0, 1],
        [1, 0, 2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 2, 0, 1],
        [1, 0, 0, 0, 4, 4, 0, 0, 0, 4, 4, 0, 0, 0, 0, 1],
        [1, 0, 3, 0, 0, 0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 1],
        [1, 0, 3, 3, 3, 2, 0, 2, 2, 2, 0, 3, 3, 3, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 2, 0, 4, 4, 2, 0, 2, 4, 4, 0, 2, 0, 0, 1],
        [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
        [1, 0, 2, 3, 0, 4, 0, 3, 3, 0, 4, 0, 3, 2, 0, 1],
        [1, 0, 0, 0, 0, 4, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1],
        [1, 0, 4, 2, 0, 4, 2, 2, 2, 0, 4, 2, 0, 4, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 3, 0, 4, 0, 3, 0, 3, 0, 4, 0, 3, 0, 0, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
    ];

    var WALL_COLORS = [
        null,
        { r: 180, g: 0, b: 0 },
        { r: 0, g: 110, b: 180 },
        { r: 0, g: 150, b: 0 },
        { r: 160, g: 120, b: 0 }
    ];

    var ENEMY_SPAWNS = [
        { x: 7.5, y: 2.5 }, { x: 13.5, y: 1.5 },
        { x: 3.5, y: 5.5 }, { x: 10.5, y: 4.5 },
        { x: 14.5, y: 7.5 }, { x: 7.5, y: 7.5 },
        { x: 1.5, y: 9.5 }, { x: 12.5, y: 9.5 },
        { x: 5.5, y: 11.5 }, { x: 9.5, y: 11.5 },
        { x: 7.5, y: 13.5 }, { x: 14.5, y: 13.5 },
        { x: 3.5, y: 14.5 }, { x: 11.5, y: 14.5 }
    ];

    // ==================== STATE ====================
    var gameArea, canvas, ctx;
    var hpFillEl, scoreEl, killsEl, fpsEl, messageEl, hpTextEl;
    var player, enemies, keys;
    var isGameOver, isStarted, isPaused;
    var kills, totalEnemies, score;
    var lastTime, frameCount, fpsTime, currentFps, animId;
    var zBuffer;
    var shootCooldown, shootFlash, damageFlash;
    var SHOOT_COOLDOWN = 300;
    var enemySpriteCanvas, deadSpriteCanvas;

    // ==================== UI ====================
    function createUI(parentEl) {
        parentEl.innerHTML = [
            '<div id="doom-container">',
            '  <div id="doom-header">\u2620 BC DOOM \u2620</div>',
            '  <div id="doom-game-wrap">',
            '    <canvas id="doom-canvas" width="' + SCREEN_W + '" height="' + SCREEN_H + '"></canvas>',
            '    <div id="doom-hud">',
            '      <div id="doom-hud-left">',
            '        <span class="doom-hud-label">HP</span>',
            '        <div id="doom-hp-bar"><div id="doom-hp-fill"></div></div>',
            '        <span id="doom-hp-text">100</span>',
            '      </div>',
            '      <div id="doom-hud-center">',
            '        <span id="doom-kills">Kills: 0/0</span>',
            '        <span id="doom-score">Score: 0</span>',
            '      </div>',
            '      <div id="doom-hud-right">',
            '        <span id="doom-fps">FPS: 0</span>',
            '      </div>',
            '    </div>',
            '    <div id="doom-message"></div>',
            '  </div>',
            '  <div id="doom-controls">',
            '    <span>WASD / Arrows: Move</span>',
            '    <span>Mouse / Q,E: Look</span>',
            '    <span>Click / Space: Shoot</span>',
            '    <span>P: Pause</span>',
            '  </div>',
            '</div>'
        ].join('\n');

        gameArea = document.getElementById('doom-container');
        canvas = document.getElementById('doom-canvas');
        ctx = canvas.getContext('2d');
        hpFillEl = document.getElementById('doom-hp-fill');
        hpTextEl = document.getElementById('doom-hp-text');
        scoreEl = document.getElementById('doom-score');
        killsEl = document.getElementById('doom-kills');
        fpsEl = document.getElementById('doom-fps');
        messageEl = document.getElementById('doom-message');

        zBuffer = new Float64Array(SCREEN_W);
        keys = {};
        isStarted = false;
        isGameOver = false;

        gameArea.setAttribute('tabindex', '0');
        gameArea.addEventListener('keydown', onKeyDown);
        gameArea.addEventListener('keyup', onKeyUp);
        canvas.addEventListener('click', onCanvasClick);
        canvas.addEventListener('mousemove', onMouseMove);
        canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

        gameArea.focus();
        generateSprites();

        showMessage('\u2620 BC DOOM \u2620\n\nClick to start\n\nWASD to move\nMouse to look\nClick to shoot\n\nKill all demons to win!');
    }

    // ==================== INPUT ====================
    function onKeyDown(e) {
        var k = e.key.toLowerCase();
        keys[k] = true;

        if (e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (!isStarted || isGameOver) { startNewGame(); return; }
            playerShoot();
        }
        if (k === 'p' || k === 'escape') {
            if (isStarted && !isGameOver) togglePause();
        }
        var suppress = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd', 'q', 'e'];
        if (suppress.indexOf(k) !== -1) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    function onKeyUp(e) {
        keys[e.key.toLowerCase()] = false;
    }

    function onCanvasClick() {
        if (!isStarted || isGameOver) { startNewGame(); return; }
        if (isPaused) { togglePause(); return; }
        if (document.pointerLockElement !== canvas) {
            try { canvas.requestPointerLock(); } catch (ex) { }
        }
        playerShoot();
    }

    function onMouseMove(e) {
        if (!isStarted || isGameOver || isPaused) return;
        if (document.pointerLockElement === canvas) {
            player.angle += e.movementX * 0.003;
        }
    }

    // ==================== SPRITES ====================
    function generateSprites() {
        enemySpriteCanvas = document.createElement('canvas');
        enemySpriteCanvas.width = 64;
        enemySpriteCanvas.height = 64;
        var c = enemySpriteCanvas.getContext('2d');

        // Demon body
        c.fillStyle = '#cc2222';
        c.fillRect(16, 20, 32, 28);
        // Head
        c.fillStyle = '#dd3333';
        c.beginPath();
        c.arc(32, 16, 12, 0, Math.PI * 2);
        c.fill();
        // Eyes
        c.fillStyle = '#ffff00';
        c.fillRect(25, 11, 5, 5);
        c.fillRect(34, 11, 5, 5);
        // Pupils
        c.fillStyle = '#000';
        c.fillRect(27, 13, 2, 2);
        c.fillRect(36, 13, 2, 2);
        // Horns
        c.fillStyle = '#881111';
        c.beginPath(); c.moveTo(22, 8); c.lineTo(17, 0); c.lineTo(27, 7); c.fill();
        c.beginPath(); c.moveTo(42, 8); c.lineTo(47, 0); c.lineTo(37, 7); c.fill();
        // Arms
        c.fillStyle = '#bb2222';
        c.fillRect(8, 24, 8, 18);
        c.fillRect(48, 24, 8, 18);
        // Claws
        c.fillStyle = '#ffcc00';
        c.fillRect(7, 40, 4, 6);
        c.fillRect(12, 40, 4, 6);
        c.fillRect(48, 40, 4, 6);
        c.fillRect(53, 40, 4, 6);
        // Legs
        c.fillStyle = '#991111';
        c.fillRect(18, 46, 11, 14);
        c.fillRect(35, 46, 11, 14);
        // Feet
        c.fillStyle = '#661111';
        c.fillRect(15, 57, 16, 7);
        c.fillRect(33, 57, 16, 7);
        // Mouth
        c.fillStyle = '#440000';
        c.fillRect(26, 22, 12, 4);
        c.fillStyle = '#ffffff';
        c.fillRect(27, 22, 3, 3);
        c.fillRect(31, 22, 2, 3);
        c.fillRect(34, 22, 3, 3);

        deadSpriteCanvas = document.createElement('canvas');
        deadSpriteCanvas.width = 64;
        deadSpriteCanvas.height = 64;
        var d = deadSpriteCanvas.getContext('2d');
        // Dead enemy pool
        d.fillStyle = '#661111';
        d.beginPath();
        d.ellipse(32, 48, 24, 10, 0, 0, Math.PI * 2);
        d.fill();
        d.fillStyle = '#441111';
        d.beginPath();
        d.ellipse(32, 48, 18, 6, 0, 0, Math.PI * 2);
        d.fill();
        // X eyes
        d.strokeStyle = '#ffff00';
        d.lineWidth = 2;
        d.beginPath(); d.moveTo(22, 44); d.lineTo(28, 50); d.stroke();
        d.beginPath(); d.moveTo(28, 44); d.lineTo(22, 50); d.stroke();
        d.beginPath(); d.moveTo(36, 44); d.lineTo(42, 50); d.stroke();
        d.beginPath(); d.moveTo(42, 44); d.lineTo(36, 50); d.stroke();
    }

    // ==================== GAME FLOW ====================
    function startNewGame() {
        player = { x: 1.5, y: 1.5, angle: 0, hp: PLAYER_MAX_HP };
        enemies = [];
        keys = {};
        kills = 0;
        score = 0;
        isGameOver = false;
        isPaused = false;
        isStarted = true;
        shootCooldown = 0;
        shootFlash = 0;
        damageFlash = 0;

        for (var i = 0; i < ENEMY_SPAWNS.length; i++) {
            var sp = ENEMY_SPAWNS[i];
            if (MAP[Math.floor(sp.y)][Math.floor(sp.x)] === 0) {
                enemies.push({
                    x: sp.x, y: sp.y,
                    hp: ENEMY_MAX_HP, alive: true,
                    lastShot: 0, state: 'idle', hitFlash: 0
                });
            }
        }
        totalEnemies = enemies.length;

        hideMessage();
        updateHud();

        lastTime = performance.now();
        fpsTime = lastTime;
        frameCount = 0;
        currentFps = 0;

        if (animId) cancelAnimationFrame(animId);
        animId = requestAnimationFrame(gameLoop);
        gameArea.focus();
    }

    function showMessage(text) {
        messageEl.textContent = text;
        messageEl.style.display = 'flex';
    }

    function hideMessage() {
        messageEl.style.display = 'none';
    }

    function togglePause() {
        isPaused = !isPaused;
        if (isPaused) {
            showMessage('PAUSED\n\nPress P or Click to resume');
            try { if (document.pointerLockElement) document.exitPointerLock(); } catch (ex) { }
        } else {
            hideMessage();
            lastTime = performance.now();
        }
    }

    function endGame(victory) {
        isGameOver = true;
        if (animId) cancelAnimationFrame(animId);
        try { if (document.pointerLockElement) document.exitPointerLock(); } catch (ex) { }

        score = kills * 100 + Math.max(0, player.hp) * 10;
        if (victory) {
            showMessage('VICTORY!\n\nAll demons eliminated!\nKills: ' + kills + '/' + totalEnemies +
                '\nScore: ' + score + '\n\nClick or SPACE to play again');
        } else {
            showMessage('YOU DIED\n\nKills: ' + kills + '/' + totalEnemies +
                '\nScore: ' + score + '\n\nClick or SPACE to restart');
        }
        updateHud();

        try {
            Microsoft.Dynamics.NAV.InvokeExtensibilityMethod('OnGameOver', [score, kills, totalEnemies]);
        } catch (e) { }
    }

    // ==================== UPDATE ====================
    function updateHud() {
        var hpPct = Math.max(0, player.hp / PLAYER_MAX_HP * 100);
        hpFillEl.style.width = hpPct + '%';
        hpFillEl.style.background = hpPct > 50 ? '#00cc44' : hpPct > 25 ? '#ccaa00' : '#cc2222';
        hpTextEl.textContent = Math.max(0, player.hp);
        killsEl.textContent = 'Kills: ' + kills + '/' + totalEnemies;
        scoreEl.textContent = 'Score: ' + (kills * 100 + Math.max(0, player.hp) * 10);
        fpsEl.textContent = 'FPS: ' + currentFps;
    }

    function update(dt) {
        var cos = Math.cos(player.angle);
        var sin = Math.sin(player.angle);
        var speed = MOVE_SPEED * dt;
        var moveX = 0, moveY = 0;

        if (keys['w'] || keys['arrowup']) { moveX += cos * speed; moveY += sin * speed; }
        if (keys['s'] || keys['arrowdown']) { moveX -= cos * speed; moveY -= sin * speed; }
        if (keys['a']) { moveX += sin * speed; moveY -= cos * speed; }
        if (keys['d']) { moveX -= sin * speed; moveY += cos * speed; }
        if (keys['q'] || keys['arrowleft']) player.angle -= ROT_SPEED * dt;
        if (keys['e'] || keys['arrowright']) player.angle += ROT_SPEED * dt;

        // Player-wall collision
        if (moveX !== 0) {
            var checkX = player.x + moveX + PLAYER_RADIUS * (moveX > 0 ? 1 : -1);
            if (MAP[Math.floor(player.y)][Math.floor(checkX)] === 0) player.x += moveX;
        }
        if (moveY !== 0) {
            var checkY = player.y + moveY + PLAYER_RADIUS * (moveY > 0 ? 1 : -1);
            if (MAP[Math.floor(checkY)][Math.floor(player.x)] === 0) player.y += moveY;
        }

        // Timers
        if (shootCooldown > 0) shootCooldown -= dt * 16.67;
        if (shootFlash > 0) shootFlash -= dt * 16.67;
        if (damageFlash > 0) damageFlash -= dt * 16.67;

        // Enemy AI
        var aliveCount = 0;
        var now = performance.now();
        for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (!e.alive) continue;
            aliveCount++;
            if (e.hitFlash > 0) e.hitFlash -= dt * 16.67;

            var dx = player.x - e.x;
            var dy = player.y - e.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            var canSee = dist < ENEMY_SIGHT_RANGE && hasLineOfSight(e.x, e.y, player.x, player.y);

            if (canSee) {
                e.state = 'chase';
                // Move toward player
                if (dist > 0.8) {
                    var moveDir = Math.atan2(dy, dx);
                    var ex = e.x + Math.cos(moveDir) * ENEMY_SPEED * dt;
                    var ey = e.y + Math.sin(moveDir) * ENEMY_SPEED * dt;
                    if (MAP[Math.floor(e.y)][Math.floor(ex)] === 0) e.x = ex;
                    if (MAP[Math.floor(ey)][Math.floor(e.x)] === 0) e.y = ey;
                }
                // Shoot at player
                if (now - e.lastShot > ENEMY_SHOOT_COOLDOWN) {
                    e.lastShot = now;
                    var hitChance = Math.max(0.15, 0.65 - dist * 0.05);
                    if (Math.random() < hitChance) {
                        var dmg = Math.max(2, Math.floor(ENEMY_DAMAGE * (1 - dist / ENEMY_SIGHT_RANGE * 0.4)));
                        player.hp -= dmg;
                        damageFlash = 250;
                        if (player.hp <= 0) {
                            player.hp = 0;
                            endGame(false);
                            return;
                        }
                    }
                }
            } else {
                e.state = 'idle';
            }
        }

        if (aliveCount === 0 && isStarted) {
            endGame(true);
            return;
        }

        updateHud();
    }

    function hasLineOfSight(x1, y1, x2, y2) {
        var dx = x2 - x1;
        var dy = y2 - y1;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var steps = Math.ceil(dist * 5);
        for (var i = 1; i < steps; i++) {
            var t = i / steps;
            if (MAP[Math.floor(y1 + dy * t)][Math.floor(x1 + dx * t)] !== 0) return false;
        }
        return true;
    }

    // ==================== SHOOTING ====================
    function playerShoot() {
        if (!isStarted || isGameOver || isPaused) return;
        if (shootCooldown > 0) return;

        shootCooldown = SHOOT_COOLDOWN;
        shootFlash = 120;

        var bestDist = Infinity;
        var bestEnemy = null;

        for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (!e.alive) continue;

            var dx = e.x - player.x;
            var dy = e.y - player.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            var angleToEnemy = Math.atan2(dy, dx);
            var angleDiff = angleToEnemy - player.angle;

            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

            var tolerance = Math.atan2(0.5, dist);
            if (Math.abs(angleDiff) < tolerance && dist < 16 &&
                hasLineOfSight(player.x, player.y, e.x, e.y)) {
                if (dist < bestDist) {
                    bestDist = dist;
                    bestEnemy = e;
                }
            }
        }

        if (bestEnemy) {
            var dmg = Math.max(5, Math.floor(PLAYER_DAMAGE * (1 - bestDist / 20)));
            bestEnemy.hp -= dmg;
            bestEnemy.hitFlash = 180;
            if (bestEnemy.hp <= 0) {
                bestEnemy.alive = false;
                bestEnemy.state = 'dead';
                kills++;
            }
        }
    }

    // ==================== RAYCASTING ====================
    function castRays() {
        // Ceiling
        var ceilGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_H / 2);
        ceilGrad.addColorStop(0, '#080810');
        ceilGrad.addColorStop(1, '#1a1a33');
        ctx.fillStyle = ceilGrad;
        ctx.fillRect(0, 0, SCREEN_W, SCREEN_H / 2);

        // Floor
        var floorGrad = ctx.createLinearGradient(0, SCREEN_H / 2, 0, SCREEN_H);
        floorGrad.addColorStop(0, '#2a2a1a');
        floorGrad.addColorStop(1, '#444433');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, SCREEN_H / 2, SCREEN_W, SCREEN_H / 2);

        // Cast a ray for each screen column
        for (var x = 0; x < SCREEN_W; x++) {
            var rayAngle = player.angle - HALF_FOV + (x / SCREEN_W) * FOV;
            var rSin = Math.sin(rayAngle);
            var rCos = Math.cos(rayAngle);

            // DDA setup
            var mapX = Math.floor(player.x);
            var mapY = Math.floor(player.y);
            var deltaDistX = (rCos === 0) ? 1e10 : Math.abs(1 / rCos);
            var deltaDistY = (rSin === 0) ? 1e10 : Math.abs(1 / rSin);
            var stepX, stepY, sideDistX, sideDistY;

            if (rCos < 0) {
                stepX = -1;
                sideDistX = (player.x - mapX) * deltaDistX;
            } else {
                stepX = 1;
                sideDistX = (mapX + 1 - player.x) * deltaDistX;
            }
            if (rSin < 0) {
                stepY = -1;
                sideDistY = (player.y - mapY) * deltaDistY;
            } else {
                stepY = 1;
                sideDistY = (mapY + 1 - player.y) * deltaDistY;
            }

            // DDA loop
            var hit = 0, side = 0;
            while (hit === 0) {
                if (sideDistX < sideDistY) {
                    sideDistX += deltaDistX;
                    mapX += stepX;
                    side = 0;
                } else {
                    sideDistY += deltaDistY;
                    mapY += stepY;
                    side = 1;
                }
                if (mapX < 0 || mapX >= MAP_SIZE || mapY < 0 || mapY >= MAP_SIZE) { hit = 1; break; }
                if (MAP[mapY][mapX] > 0) hit = MAP[mapY][mapX];
            }

            // Perpendicular distance (no fisheye)
            var perpDist;
            if (side === 0) {
                perpDist = (mapX - player.x + (1 - stepX) / 2) / rCos;
            } else {
                perpDist = (mapY - player.y + (1 - stepY) / 2) / rSin;
            }
            if (perpDist < 0.01) perpDist = 0.01;
            zBuffer[x] = perpDist;

            // Wall strip
            var wallHeight = Math.floor(SCREEN_H / perpDist);
            var drawStart = Math.max(0, Math.floor((SCREEN_H - wallHeight) / 2));
            var drawEnd = Math.min(SCREEN_H, Math.floor((SCREEN_H + wallHeight) / 2));

            // Wall color + shading
            var wc = WALL_COLORS[hit] || WALL_COLORS[1];
            var shade = side === 1 ? 0.65 : 1.0;
            var fog = Math.max(0.12, 1.0 - perpDist / 14);
            shade *= fog;

            // Subtle texture: wall hit position
            var wallX;
            if (side === 0) wallX = player.y + perpDist * rSin;
            else wallX = player.x + perpDist * rCos;
            wallX -= Math.floor(wallX);
            if (Math.floor(wallX * 8) % 2 === 0) shade *= 0.92;

            ctx.fillStyle = 'rgb(' + Math.floor(wc.r * shade) + ',' +
                Math.floor(wc.g * shade) + ',' + Math.floor(wc.b * shade) + ')';
            ctx.fillRect(x, drawStart, 1, drawEnd - drawStart);
        }
    }

    // ==================== SPRITES ====================
    function drawSprites() {
        var spriteList = [];
        for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            var dx = e.x - player.x;
            var dy = e.y - player.y;
            spriteList.push({ enemy: e, dist: Math.sqrt(dx * dx + dy * dy), dx: dx, dy: dy });
        }
        spriteList.sort(function (a, b) { return b.dist - a.dist; });

        for (var i = 0; i < spriteList.length; i++) {
            var s = spriteList[i];
            var e = s.enemy;

            var angleToSprite = Math.atan2(s.dy, s.dx) - player.angle;
            while (angleToSprite > Math.PI) angleToSprite -= Math.PI * 2;
            while (angleToSprite < -Math.PI) angleToSprite += Math.PI * 2;

            if (Math.abs(angleToSprite) > HALF_FOV + 0.3) continue;
            if (s.dist < 0.3) continue;

            var screenX = Math.floor((angleToSprite / FOV + 0.5) * SCREEN_W);
            var spriteHeight = Math.floor(SCREEN_H * 0.65 / s.dist);
            var spriteWidth = spriteHeight;

            var drawStartX = Math.floor(screenX - spriteWidth / 2);
            var drawStartY = Math.floor((SCREEN_H - spriteHeight) / 2);

            var spriteImg = e.alive ? enemySpriteCanvas : deadSpriteCanvas;

            if (!e.alive) {
                spriteHeight = Math.floor(spriteHeight * 0.35);
                drawStartY = Math.floor(SCREEN_H / 2 + spriteHeight * 0.2);
            }

            var srcW = spriteImg.width;
            var srcH = spriteImg.height;

            // Draw column by column with z-buffer check
            for (var sx = 0; sx < spriteWidth; sx++) {
                var screenCol = drawStartX + sx;
                if (screenCol < 0 || screenCol >= SCREEN_W) continue;
                if (s.dist >= zBuffer[screenCol]) continue;

                var srcX = Math.floor(sx / spriteWidth * srcW);

                ctx.drawImage(spriteImg, srcX, 0, 1, srcH, screenCol, drawStartY, 1, spriteHeight);

                // Hit flash
                if (e.alive && e.hitFlash > 0) {
                    ctx.globalAlpha = e.hitFlash / 300;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(screenCol, drawStartY, 1, spriteHeight);
                    ctx.globalAlpha = 1.0;
                }
            }
        }
    }

    // ==================== WEAPON / HUD DRAWING ====================
    function drawWeapon() {
        var cx = SCREEN_W / 2;
        var bobY = 0;
        if (keys['w'] || keys['s'] || keys['a'] || keys['d'] || keys['arrowup'] || keys['arrowdown']) {
            bobY = Math.sin(performance.now() * 0.008) * 5;
        }
        var gy = SCREEN_H - 110 + bobY;

        // Barrel
        ctx.fillStyle = '#555';
        ctx.fillRect(cx - 5, gy, 10, 55);
        // Body
        ctx.fillStyle = '#777';
        ctx.fillRect(cx - 18, gy + 30, 36, 55);
        // Grip
        ctx.fillStyle = '#553311';
        ctx.fillRect(cx - 9, gy + 60, 18, 40);
        // Detail
        ctx.fillStyle = '#999';
        ctx.fillRect(cx - 3, gy + 2, 6, 28);
        // Slide lines
        ctx.fillStyle = '#444';
        ctx.fillRect(cx - 16, gy + 35, 32, 2);
        ctx.fillRect(cx - 16, gy + 42, 32, 2);

        // Muzzle flash
        if (shootFlash > 0) {
            var fs = 15 + shootFlash / 4;
            ctx.globalAlpha = Math.min(1, shootFlash / 80);
            ctx.fillStyle = '#ffff44';
            ctx.beginPath(); ctx.arc(cx, gy - 8, fs, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(cx, gy - 8, fs * 0.4, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1.0;
        }
    }

    function drawCrosshair() {
        var cx = SCREEN_W / 2, cy = SCREEN_H / 2;
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 5, cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 5, cy); ctx.lineTo(cx + 14, cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy - 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy + 5); ctx.lineTo(cx, cy + 14); ctx.stroke();
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }

    function drawMinimap() {
        var ox = SCREEN_W - MINIMAP_SIZE - 8;
        var oy = 8;

        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#000';
        ctx.fillRect(ox - 1, oy - 1, MINIMAP_SIZE + 2, MINIMAP_SIZE + 2);
        ctx.globalAlpha = 0.75;

        for (var my = 0; my < MAP_SIZE; my++) {
            for (var mx = 0; mx < MAP_SIZE; mx++) {
                if (MAP[my][mx] > 0) {
                    var wc = WALL_COLORS[MAP[my][mx]];
                    ctx.fillStyle = 'rgb(' + wc.r + ',' + wc.g + ',' + wc.b + ')';
                } else {
                    ctx.fillStyle = '#1a1a2e';
                }
                ctx.fillRect(ox + mx * MINIMAP_SCALE, oy + my * MINIMAP_SCALE, MINIMAP_SCALE, MINIMAP_SCALE);
            }
        }

        // Enemies on minimap
        for (var i = 0; i < enemies.length; i++) {
            if (!enemies[i].alive) continue;
            ctx.fillStyle = '#ff4444';
            ctx.fillRect(ox + enemies[i].x * MINIMAP_SCALE - 2, oy + enemies[i].y * MINIMAP_SCALE - 2, 4, 4);
        }

        // Player
        ctx.fillStyle = '#00ff44';
        ctx.fillRect(ox + player.x * MINIMAP_SCALE - 2, oy + player.y * MINIMAP_SCALE - 2, 4, 4);
        ctx.strokeStyle = '#00ff44';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ox + player.x * MINIMAP_SCALE, oy + player.y * MINIMAP_SCALE);
        ctx.lineTo(
            ox + (player.x + Math.cos(player.angle) * 1.5) * MINIMAP_SCALE,
            oy + (player.y + Math.sin(player.angle) * 1.5) * MINIMAP_SCALE
        );
        ctx.stroke();
        ctx.globalAlpha = 1.0;
    }

    function drawDamageOverlay() {
        if (damageFlash > 0) {
            ctx.globalAlpha = Math.min(0.5, damageFlash / 400);
            ctx.fillStyle = '#ff0000';
            ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
            ctx.globalAlpha = 1.0;
        }
    }

    // ==================== RENDER + LOOP ====================
    function render() {
        castRays();
        drawSprites();
        drawWeapon();
        drawCrosshair();
        drawMinimap();
        drawDamageOverlay();
    }

    function gameLoop(timestamp) {
        if (isGameOver) return;
        if (isPaused) { animId = requestAnimationFrame(gameLoop); return; }

        var dt = Math.min(timestamp - lastTime, 50) / 16.67;
        lastTime = timestamp;

        frameCount++;
        if (timestamp - fpsTime >= 1000) {
            currentFps = frameCount;
            frameCount = 0;
            fpsTime = timestamp;
        }

        update(dt);
        if (!isGameOver) {
            render();
            animId = requestAnimationFrame(gameLoop);
        }
    }

    // ==================== PUBLIC ====================
    return {
        init: createUI,
        startGame: startNewGame,
        loadHighScores: function () { }
    };
})();

// BC Control Add-in callable functions
function StartGame() { DoomGame.startGame(); }
function LoadHighScores(highScoresJson) { DoomGame.loadHighScores(highScoresJson); }
