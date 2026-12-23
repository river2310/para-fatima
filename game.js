(() => {
    const CONFIG = window.MAZE_CONFIG;
    const WALL = 1;
    const PATH = 0;

    // Referencias DOM
    const skyBackdrop = document.getElementById('skyBackdrop');
    const titleEl = document.getElementById('gameTitle');
    const subtitleEl = document.getElementById('gameSubtitle');
    const badgesContainer = document.getElementById('collectibleBadges');
    const stepCountEl = document.getElementById('stepCount');
    const goalStatusEl = document.getElementById('goalStatus');
    const boardFrame = document.getElementById('boardFrame');
    const canvas = document.getElementById('mazeCanvas');
    const ctx = canvas.getContext('2d');
    const spriteLayer = document.getElementById('spriteLayer');
    const soundToggleBtn = document.getElementById('soundToggle');
    const soundOnIcon = document.getElementById('soundOnIcon');
    const soundOffIcon = document.getElementById('soundOffIcon');
    const musicStatusLabel = document.getElementById('musicStatusLabel');
    const newMazeBtn = document.getElementById('newMazeBtn');

    // Modal
    const modalBackdrop = document.getElementById('modalBackdrop');
    const modalIconWrap = document.getElementById('modalIconWrap');
    const modalTag = document.getElementById('modalTag');
    const modalTitle = document.getElementById('modalTitle');
    const modalBody = document.getElementById('modalBody');
    const modalQuestion = document.getElementById('modalQuestion');
    const modalMissingList = document.getElementById('modalMissingList');
    const modalPrimaryBtn = document.getElementById('modalPrimaryBtn');
    const modalSecondaryBtn = document.getElementById('modalSecondaryBtn');

    // Estado del juego
    let cols = ensureOdd(CONFIG.cols || 15);
    let rows = ensureOdd(CONFIG.rows || 15);
    let currentSeed = CONFIG.seed ?? Math.floor(Math.random() * 1_000_000);
    let grid = [];
    let startPos = { x: 1, y: 1 };
    let goalPos = { x: cols - 2, y: rows - 2 };
    let player = { x: 1, y: 1, renderX: 1, renderY: 1, facing: 1 };
    let items = [];
    let visitedTrail = new Set();
    let particles = [];
    let steps = 0;
    let isModalOpen = false;
    let hasWon = false;
    let soundEnabled = CONFIG.music?.enabledByDefault !== false;
    let audioCtx = null;
    const musicPlayer = window.createRomanticMusicPlayer ? window.createRomanticMusicPlayer(CONFIG.music) : null;

    function updateMusicButtonUI() {
        soundOnIcon.hidden = !soundEnabled;
        soundOffIcon.hidden = soundEnabled;
        const playing = Boolean(musicPlayer && musicPlayer.isPlaying());
        soundToggleBtn.classList.toggle('is-playing', soundEnabled && playing);
        if (musicStatusLabel) {
            musicStatusLabel.textContent = soundEnabled ? (playing ? 'Sonando' : 'Música') : 'Silencio';
        }
    }

    function unlockMusicOnFirstInteraction() {
        if (soundEnabled && musicPlayer && !musicPlayer.isPlaying()) {
            musicPlayer.ensureStarted();
            updateMusicButtonUI();
        }
    }

    // Sprites DOM
    let playerSpriteEl = null;
    let goalSpriteEl = null;
    let itemSpriteEls = new Map();

    // Generador pseudoaleatorio determinista (Mulberry32)
    function createRng(seed) {
        let state = seed >>> 0;
        return () => {
            state |= 0;
            state = (state + 0x6d2b79f5) | 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function ensureOdd(n) {
        const clamped = Math.max(9, Math.min(25, Math.floor(n)));
        return clamped % 2 === 0 ? clamped + 1 : clamped;
    }

    function cellKey(x, y) {
        return `${x},${y}`;
    }

    // Genera un laberinto perfecto usando Recursive Backtracker (siempre 100% resoluble)
    function generateMaze(width, height, seed) {
        const rng = createRng(seed);
        const maze = Array.from({ length: height }, () => Array(width).fill(WALL));
        const dirs = [
            { dx: 0, dy: -2 },
            { dx: 2, dy: 0 },
            { dx: 0, dy: 2 },
            { dx: -2, dy: 0 },
        ];

        const stack = [{ x: 1, y: 1 }];
        maze[1][1] = PATH;

        while (stack.length > 0) {
            const current = stack[stack.length - 1];
            const candidates = [];

            for (const { dx, dy } of dirs) {
                const nx = current.x + dx;
                const ny = current.y + dy;
                if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && maze[ny][nx] === WALL) {
                    candidates.push({ nx, ny, wx: current.x + dx / 2, wy: current.y + dy / 2 });
                }
            }

            if (candidates.length === 0) {
                stack.pop();
            } else {
                const pick = candidates[Math.floor(rng() * candidates.length)];
                maze[pick.wy][pick.wx] = PATH;
                maze[pick.ny][pick.nx] = PATH;
                stack.push({ x: pick.nx, y: pick.ny });
            }
        }

        // Abre 2 pequeños bucles extras para dar rutas más naturales y menos lineales
        const extraLoops = Math.max(2, Math.floor((width * height) / 90));
        let opened = 0;
        let attempts = 0;
        while (opened < extraLoops && attempts < 120) {
            attempts++;
            const rx = 2 + Math.floor(rng() * (width - 4));
            const ry = 2 + Math.floor(rng() * (height - 4));
            if (maze[ry][rx] !== WALL) continue;
            const horiz = maze[ry][rx - 1] === PATH && maze[ry][rx + 1] === PATH && maze[ry - 1][rx] === WALL && maze[ry + 1][rx] === WALL;
            const vert = maze[ry - 1][rx] === PATH && maze[ry + 1][rx] === PATH && maze[ry][rx - 1] === WALL && maze[ry][rx + 1] === WALL;
            if (horiz || vert) {
                maze[ry][rx] = PATH;
                opened++;
            }
        }

        return maze;
    }

    // BFS para calcular distancias desde un punto
    function computeDistances(maze, origin) {
        const dist = new Map();
        const queue = [{ x: origin.x, y: origin.y, d: 0 }];
        dist.set(cellKey(origin.x, origin.y), 0);

        const neighbors = [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
        ];

        while (queue.length > 0) {
            const curr = queue.shift();
            for (const [dx, dy] of neighbors) {
                const nx = curr.x + dx;
                const ny = curr.y + dy;
                const key = cellKey(nx, ny);
                if (
                    ny >= 0 &&
                    ny < maze.length &&
                    nx >= 0 &&
                    nx < maze[0].length &&
                    maze[ny][nx] === PATH &&
                    !dist.has(key)
                ) {
                    dist.set(key, curr.d + 1);
                    queue.push({ x: nx, y: ny, d: curr.d + 1 });
                }
            }
        }
        return dist;
    }

    function countOpenNeighbors(maze, x, y) {
        let count = 0;
        if (maze[y - 1]?.[x] === PATH) count++;
        if (maze[y + 1]?.[x] === PATH) count++;
        if (maze[y]?.[x - 1] === PATH) count++;
        if (maze[y]?.[x + 1] === PATH) count++;
        return count;
    }

    // Coloca la meta en el punto más lejano y reparte los 3 coleccionables bien separados
    function placeEntities(maze, origin, collectiblesConfig) {
        const distFromStart = computeDistances(maze, origin);
        const allCells = [];
        for (const [key, d] of distFromStart.entries()) {
            const [x, y] = key.split(',').map(Number);
            if (x === origin.x && y === origin.y) continue;
            allCells.push({ x, y, d, degree: countOpenNeighbors(maze, x, y) });
        }

        // Meta: celda más lejana del inicio
        allCells.sort((a, b) => b.d - a.d);
        const chosenGoal = { x: allCells[0].x, y: allCells[0].y };

        const chosenAnchors = [origin, chosenGoal];
        const placedItems = [];

        for (const itemCfg of collectiblesConfig) {
            let bestCell = null;
            let bestScore = -Infinity;

            for (const cell of allCells) {
                if (cell.x === chosenGoal.x && cell.y === chosenGoal.y) continue;
                if (placedItems.some((p) => p.x === cell.x && p.y === cell.y)) continue;

                // Distancia Manhattan mínima a todos los puntos ya colocados para dispersarlos bien
                const minDistToAnchors = Math.min(
                    ...chosenAnchors.map((a) => Math.abs(a.x - cell.x) + Math.abs(a.y - cell.y))
                );
                // Preferir callejones sin salida (degree === 1) para hacer más divertido explorar
                const deadEndBonus = cell.degree === 1 ? 2.5 : 0;
                const score = minDistToAnchors * 2 + deadEndBonus + Math.min(cell.d, 14) * 0.2;

                if (score > bestScore) {
                    bestScore = score;
                    bestCell = cell;
                }
            }

            const pos = bestCell ? { x: bestCell.x, y: bestCell.y } : { x: 1, y: 3 };
            chosenAnchors.push(pos);
            placedItems.push({
                ...itemCfg,
                x: pos.x,
                y: pos.y,
                collected: false,
            });
        }

        return { goal: chosenGoal, placedItems };
    }

    // Sonidos sutiles con Web Audio API (sin archivos externos)
    function playTone(frequencies, duration = 0.14, gainLevel = 0.08, type = 'sine') {
        if (!soundEnabled) return;
        try {
            if (!audioCtx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                audioCtx = new AudioCtx();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
            const now = audioCtx.currentTime;
            frequencies.forEach((freq, idx) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, now + idx * 0.085);
                gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
                gain.gain.exponentialRampToValueAtTime(gainLevel, now + idx * 0.085 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + duration);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now + idx * 0.085);
                osc.stop(now + idx * 0.085 + duration + 0.02);
            });
        } catch {
            // Ignorar si el navegador bloquea audio antes de interacción
        }
    }

    function createSvgUse(symbolId) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        const use = document.createElementNS(svgNS, 'use');
        use.setAttribute('href', `#${symbolId}`);
        svg.appendChild(use);
        return svg;
    }

    // Fondo de estrellas y luciérnagas cálidas
    function initSkyStars() {
        skyBackdrop.innerHTML = '';
        for (let i = 0; i < 48; i++) {
            const star = document.createElement('span');
            star.className = 'sky-star';
            const size = 1.4 + Math.random() * 2.2;
            star.style.width = `${size}px`;
            star.style.height = `${size}px`;
            star.style.left = `${Math.random() * 100}%`;
            star.style.top = `${Math.random() * 100}%`;
            star.style.setProperty('--dur', `${2.8 + Math.random() * 4.2}s`);
            star.style.setProperty('--delay', `${-Math.random() * 4}s`);
            skyBackdrop.appendChild(star);
        }

        for (let i = 0; i < 16; i++) {
            const ember = document.createElement('span');
            ember.className = 'sky-ember';
            const size = 3 + Math.random() * 4.5;
            ember.style.width = `${size}px`;
            ember.style.height = `${size}px`;
            ember.style.left = `${Math.random() * 100}%`;
            ember.style.top = `${25 + Math.random() * 75}%`;
            ember.style.setProperty('--dur', `${8 + Math.random() * 7}s`);
            ember.style.setProperty('--delay', `${-Math.random() * 10}s`);
            ember.style.setProperty('--drift-x', `${(Math.random() - 0.5) * 44}px`);
            skyBackdrop.appendChild(ember);
        }
    }

    // Construye las insignias SVG del HUD
    function renderHud() {
        badgesContainer.innerHTML = '';
        items.forEach((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `badge${item.collected ? ' is-collected' : ''}`;
            btn.style.setProperty('--badge-accent', item.accentColor);
            btn.title = item.collected ? `Volver a leer: ${item.label}` : `Aún sin descubrir: ${item.label}`;
            btn.appendChild(createSvgUse(`icon-${item.id}`));

            const labelSpan = document.createElement('span');
            labelSpan.textContent = item.label;
            btn.appendChild(labelSpan);

            if (item.collected) {
                btn.addEventListener('click', () => openCollectibleModal(item));
            }
            badgesContainer.appendChild(btn);
        });

        stepCountEl.textContent = String(steps);
        const allCollected = items.every((i) => i.collected);
        goalStatusEl.classList.toggle('is-unlocked', allCollected);
        goalStatusEl.innerHTML = allCollected
            ? 'Meta: <strong>¡Desbloqueada!</strong>'
            : `Meta: <strong>${items.filter((i) => i.collected).length}/${items.length}</strong>`;

        if (goalSpriteEl) {
            goalSpriteEl.classList.toggle('is-unlocked', allCollected);
        }
    }

    // Crea la capa de sprites SVG sobre el canvas
    function buildSprites() {
        spriteLayer.innerHTML = '';
        itemSpriteEls.clear();

        // Meta
        goalSpriteEl = document.createElement('div');
        goalSpriteEl.className = 'maze-sprite maze-sprite--goal';
        goalSpriteEl.appendChild(createSvgUse('icon-goal'));
        spriteLayer.appendChild(goalSpriteEl);

        // Coleccionables
        items.forEach((item) => {
            const el = document.createElement('div');
            el.className = 'maze-sprite maze-sprite--collectible';
            el.dataset.itemId = item.id;
            el.appendChild(createSvgUse(`icon-${item.id}`));
            spriteLayer.appendChild(el);
            itemSpriteEls.set(item.id, el);
        });

        // Jugador
        playerSpriteEl = document.createElement('div');
        playerSpriteEl.className = 'maze-sprite maze-sprite--player';
        playerSpriteEl.appendChild(createSvgUse('icon-player'));
        spriteLayer.appendChild(playerSpriteEl);

        positionSprites();
    }

    function positionSprites() {
        const rect = boardFrame.getBoundingClientRect();
        const cellW = rect.width / cols;
        const cellH = rect.height / rows;

        if (goalSpriteEl) {
            goalSpriteEl.style.width = `${cellW}px`;
            goalSpriteEl.style.height = `${cellH}px`;
            goalSpriteEl.style.left = `${goalPos.x * cellW}px`;
            goalSpriteEl.style.top = `${goalPos.y * cellH}px`;
        }

        items.forEach((item) => {
            const el = itemSpriteEls.get(item.id);
            if (!el) return;
            el.style.display = item.collected ? 'none' : 'grid';
            el.style.width = `${cellW}px`;
            el.style.height = `${cellH}px`;
            el.style.left = `${item.x * cellW}px`;
            el.style.top = `${item.y * cellH}px`;
        });

        if (playerSpriteEl) {
            playerSpriteEl.style.width = `${cellW}px`;
            playerSpriteEl.style.height = `${cellH}px`;
            playerSpriteEl.style.left = `${player.renderX * cellW}px`;
            playerSpriteEl.style.top = `${player.renderY * cellH}px`;
            playerSpriteEl.style.transform = `scaleX(${player.facing})`;
        }
    }

    // Partículas de celebración
    function spawnParticles(gridX, gridY, color, count = 18) {
        const cellW = canvas.width / cols;
        const cellH = canvas.height / rows;
        const cx = (gridX + 0.5) * cellW;
        const cy = (gridY + 0.5) * cellH;
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const speed = 1.4 + Math.random() * 3.4;
            particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.02 + Math.random() * 0.02,
                size: 2.5 + Math.random() * 3.5,
                color,
            });
        }
    }

    // Ajusta resolución del canvas según DPR
    function resizeCanvas() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = boardFrame.getBoundingClientRect();
        canvas.width = Math.max(300, Math.round(rect.width * dpr));
        canvas.height = Math.max(300, Math.round(rect.height * dpr));
        positionSprites();
    }

    // Dibuja el laberinto y efectos de brillo/rastro
    function drawMaze() {
        const w = canvas.width;
        const h = canvas.height;
        const cellW = w / cols;
        const cellH = h / rows;

        // Fondo de pasillos en ciruela nocturno profundo
        ctx.fillStyle = '#120a15';
        ctx.fillRect(0, 0, w, h);

        // Rastro suave cálido de celdas visitadas
        for (const key of visitedTrail) {
            const [vx, vy] = key.split(',').map(Number);
            ctx.fillStyle = 'rgba(214, 146, 120, 0.11)';
            ctx.fillRect(vx * cellW + 1, vy * cellH + 1, cellW - 2, cellH - 2);
        }

        // Halo tipo luz de vela bajo el jugador
        const px = (player.renderX + 0.5) * cellW;
        const py = (player.renderY + 0.5) * cellH;
        const halo = ctx.createRadialGradient(px, py, cellW * 0.1, px, py, cellW * 2.3);
        halo.addColorStop(0, 'rgba(245, 206, 144, 0.32)');
        halo.addColorStop(0.55, 'rgba(157, 44, 67, 0.13)');
        halo.addColorStop(1, 'rgba(157, 44, 67, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, cellW * 2.3, 0, Math.PI * 2);
        ctx.fill();

        // Muros aterciopelados en tono vino/ciruela oscuro con borde dorado tenue
        const pad = Math.max(1, cellW * 0.06);
        const radius = Math.max(2, cellW * 0.22);

        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                if (grid[y][x] !== WALL) continue;
                const rx = x * cellW + pad;
                const ry = y * cellH + pad;
                const rw = cellW - pad * 2;
                const rh = cellH - pad * 2;

                ctx.fillStyle = '#2b1628';
                roundRect(ctx, rx, ry, rw, rh, radius);
                ctx.fill();

                ctx.strokeStyle = 'rgba(232, 188, 132, 0.2)';
                ctx.lineWidth = Math.max(1, cellW * 0.03);
                ctx.stroke();
            }
        }

        // Partículas activas
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;
            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function roundRect(context, x, y, width, height, radius) {
        context.beginPath();
        context.moveTo(x + radius, y);
        context.arcTo(x + width, y, x + width, y + height, radius);
        context.arcTo(x + width, y + height, x, y + height, radius);
        context.arcTo(x, y + height, x, y, radius);
        context.arcTo(x, y, x + width, y, radius);
        context.closePath();
    }

    // Bucle de animación (interpola suavemente la posición del jugador)
    function tick() {
        const lerp = 0.28;
        player.renderX += (player.x - player.renderX) * lerp;
        player.renderY += (player.y - player.renderY) * lerp;

        if (Math.abs(player.x - player.renderX) < 0.005) player.renderX = player.x;
        if (Math.abs(player.y - player.renderY) < 0.005) player.renderY = player.y;

        drawMaze();
        positionSprites();
        requestAnimationFrame(tick);
    }

    // Movimiento del jugador
    function tryMove(dx, dy) {
        unlockMusicOnFirstInteraction();
        if (isModalOpen) return;

        if (dx < 0) player.facing = -1;
        if (dx > 0) player.facing = 1;

        const nx = player.x + dx;
        const ny = player.y + dy;

        if (ny < 0 || ny >= rows || nx < 0 || nx >= cols || grid[ny][nx] === WALL) {
            playTone([180], 0.06, 0.03, 'triangle');
            return;
        }

        player.x = nx;
        player.y = ny;
        steps++;
        visitedTrail.add(cellKey(nx, ny));
        playTone([340 + (steps % 4) * 25], 0.05, 0.025, 'sine');

        checkTileEvents();
        renderHud();
    }

    function checkTileEvents() {
        // ¿Recogió uno de los 3 elementos?
        const foundItem = items.find((item) => !item.collected && item.x === player.x && item.y === player.y);
        if (foundItem) {
            foundItem.collected = true;
            spawnParticles(foundItem.x, foundItem.y, foundItem.accentColor, 24);
            playTone([523.25, 659.25, 783.99], 0.18, 0.08, 'sine');
            renderHud();
            openCollectibleModal(foundItem);
            return;
        }

        // ¿Llegó a la meta?
        if (player.x === goalPos.x && player.y === goalPos.y) {
            const missing = items.filter((i) => !i.collected);
            if (missing.length > 0) {
                playTone([330, 294], 0.14, 0.06, 'triangle');
                openIncompleteModal(missing);
            } else {
                hasWon = true;
                spawnParticles(goalPos.x, goalPos.y, '#e2b46c', 36);
                spawnParticles(goalPos.x, goalPos.y, '#b9485c', 24);
                playTone([523.25, 659.25, 783.99, 1046.5], 0.25, 0.09, 'sine');
                openWinModal();
            }
        }
    }

    // Gestión de modales
    function openModal({ iconId, tag, title, body, question, missingItems, primaryText, onPrimary, secondaryText, onSecondary }) {
        isModalOpen = true;
        modalIconWrap.innerHTML = '';
        if (iconId) {
            modalIconWrap.appendChild(createSvgUse(iconId));
        }

        modalTag.textContent = tag || '';
        modalTag.hidden = !tag;
        modalTitle.textContent = title;
        modalBody.textContent = body;

        if (question) {
            modalQuestion.textContent = question;
            modalQuestion.hidden = false;
        } else {
            modalQuestion.hidden = true;
        }

        modalMissingList.innerHTML = '';
        if (missingItems && missingItems.length > 0) {
            missingItems.forEach((item) => {
                const li = document.createElement('li');
                li.appendChild(createSvgUse(`icon-${item.id}`));
                const span = document.createElement('span');
                span.textContent = item.label;
                li.appendChild(span);
                modalMissingList.appendChild(li);
            });
            modalMissingList.hidden = false;
        } else {
            modalMissingList.hidden = true;
        }

        modalPrimaryBtn.textContent = primaryText || 'Continuar';
        modalPrimaryBtn.onclick = () => {
            closeModal();
            if (onPrimary) onPrimary();
        };

        if (secondaryText) {
            modalSecondaryBtn.textContent = secondaryText;
            modalSecondaryBtn.hidden = false;
            modalSecondaryBtn.onclick = () => {
                closeModal();
                if (onSecondary) onSecondary();
            };
        } else {
            modalSecondaryBtn.hidden = true;
            modalSecondaryBtn.onclick = null;
        }

        modalBackdrop.hidden = false;
        modalPrimaryBtn.focus();
    }

    function closeModal() {
        isModalOpen = false;
        modalBackdrop.hidden = true;
    }

    function openIntroModal() {
        if (!CONFIG.introModal) return;
        openModal({
            iconId: 'icon-goal',
            tag: CONFIG.introModal.tag,
            title: CONFIG.introModal.heading,
            body: CONFIG.introModal.message,
            primaryText: CONFIG.introModal.buttonText || 'Comenzar',
            onPrimary: () => unlockMusicOnFirstInteraction(),
        });
    }

    function openCollectibleModal(item) {
        openModal({
            iconId: `icon-${item.id}`,
            tag: item.badgeTitle,
            title: item.heading,
            body: item.message,
            question: item.question,
            primaryText: 'Seguir explorando',
        });
    }

    function openIncompleteModal(missing) {
        openModal({
            iconId: 'icon-goal',
            tag: 'Meta bloqueada',
            title: CONFIG.incompleteGoal.heading,
            body: CONFIG.incompleteGoal.message,
            missingItems: missing,
            primaryText: CONFIG.incompleteGoal.buttonText,
        });
    }

    function openWinModal() {
        openModal({
            iconId: 'icon-goal',
            tag: `Completado en ${steps} pasos`,
            title: CONFIG.winModal.heading,
            body: CONFIG.winModal.message,
            question: CONFIG.winModal.closingNote,
            primaryText: CONFIG.winModal.replayButtonText,
            onPrimary: () => startNewGame(currentSeed),
            secondaryText: 'Quedarme aquí',
        });
    }

    // Inicializa o reinicia partida
    function startNewGame(seed, showIntro = false) {
        currentSeed = seed;
        cols = ensureOdd(CONFIG.cols || 15);
        rows = ensureOdd(CONFIG.rows || 15);
        grid = generateMaze(cols, rows, currentSeed);
        startPos = { x: 1, y: 1 };

        const placed = placeEntities(grid, startPos, CONFIG.collectibles);
        goalPos = placed.goal;
        items = placed.placedItems;

        player = { x: startPos.x, y: startPos.y, renderX: startPos.x, renderY: startPos.y, facing: 1 };
        visitedTrail = new Set([cellKey(startPos.x, startPos.y)]);
        particles = [];
        steps = 0;
        hasWon = false;

        closeModal();
        buildSprites();
        renderHud();
        resizeCanvas();

        if (showIntro) {
            openIntroModal();
        }
    }

    // Eventos de teclado
    const keyMap = {
        ArrowUp: [0, -1],
        KeyW: [0, -1],
        ArrowDown: [0, 1],
        KeyS: [0, 1],
        ArrowLeft: [-1, 0],
        KeyA: [-1, 0],
        ArrowRight: [1, 0],
        KeyD: [1, 0],
    };

    window.addEventListener('keydown', (e) => {
        if (isModalOpen) {
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                modalPrimaryBtn.click();
            }
            return;
        }
        const dir = keyMap[e.code];
        if (dir) {
            e.preventDefault();
            tryMove(dir[0], dir[1]);
        }
    });

    // Eventos de D-Pad (clic / toque con repetición al mantener pulsado)
    const dirMap = {
        up: [0, -1],
        down: [0, 1],
        left: [-1, 0],
        right: [1, 0],
    };

    document.querySelectorAll('.dpad-btn').forEach((btn) => {
        let holdTimer = null;
        const dir = dirMap[btn.dataset.dir];

        const startMove = (e) => {
            e.preventDefault();
            btn.classList.add('is-pressed');
            tryMove(dir[0], dir[1]);
            holdTimer = window.setInterval(() => tryMove(dir[0], dir[1]), 145);
        };

        const stopMove = () => {
            btn.classList.remove('is-pressed');
            if (holdTimer) {
                clearInterval(holdTimer);
                holdTimer = null;
            }
        };

        btn.addEventListener('pointerdown', startMove);
        btn.addEventListener('pointerup', stopMove);
        btn.addEventListener('pointerleave', stopMove);
        btn.addEventListener('pointercancel', stopMove);
    });

    // Gestos táctiles (swipe) sobre el tablero
    let touchStart = null;
    boardFrame.addEventListener('pointerdown', (e) => {
        touchStart = { x: e.clientX, y: e.clientY };
    });

    boardFrame.addEventListener('pointerup', (e) => {
        if (!touchStart) return;
        const dx = e.clientX - touchStart.x;
        const dy = e.clientY - touchStart.y;
        touchStart = null;
        const threshold = 24;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
        if (Math.abs(dx) > Math.abs(dy)) {
            tryMove(dx > 0 ? 1 : -1, 0);
        } else {
            tryMove(0, dy > 0 ? 1 : -1);
        }
    });

    // Botones de barra superior
    soundToggleBtn.addEventListener('click', () => {
        if (soundEnabled && musicPlayer && !musicPlayer.isPlaying()) {
            musicPlayer.ensureStarted();
            updateMusicButtonUI();
            return;
        }
        soundEnabled = !soundEnabled;
        if (musicPlayer) {
            musicPlayer.setEnabled(soundEnabled);
        }
        updateMusicButtonUI();
    });

    newMazeBtn.addEventListener('click', () => {
        const nextSeed = Math.floor(Math.random() * 1_000_000);
        startNewGame(nextSeed);
    });

    modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop && !hasWon) {
            closeModal();
            unlockMusicOnFirstInteraction();
        }
    });

    window.addEventListener('resize', resizeCanvas);

    // Arranque inicial
    document.title = CONFIG.title;
    titleEl.textContent = CONFIG.title;
    subtitleEl.textContent = CONFIG.subtitle;
    updateMusicButtonUI();
    initSkyStars();
    startNewGame(currentSeed, true);
    requestAnimationFrame(tick);
})();
