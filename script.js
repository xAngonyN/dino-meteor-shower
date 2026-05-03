const player = document.getElementById('player');

// Registrar Service Worker para PWA
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').then(reg => {
            console.log('SW registrado', reg);
        }).catch(err => {
            console.log('Error SW', err);
        });
    });
}
const gameContainer = document.querySelector('.game-container');
const scoreElement = document.getElementById('score');
const warningMsg = document.getElementById('warning-msg');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScoreElement = document.getElementById('final-score');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const shieldBarContainer = document.getElementById('shield-bar-container');
const shieldBar = document.getElementById('shield-bar');

let isJumping = false;
let isGameOver = true;
let score = 0;
let obstacles = [];
let gameLoopId;
let obstacleTimerId;
let gravity = 0.9;
let playerY = 0;
let playerVelocity = 0;
let gameSpeed = 4;

// Movimiento lateral
let playerX = 50;
let isMovingLeft = false;
let isMovingRight = false;
let playerLateralSpeed = 5;

// Evento Meteor Shower
let isMeteorShower = false;
let isNightZone = false;
let isDoublePoints = false;
let meteorShowerStartScore = 0;
let lastEventScore = 0;
let nextEventThreshold = 600; // Cada 600 puntos aparecerá la zona roja
let shieldTimerId, slowMotionTimerId, doublePointsTimerId, deflectTimerId;
let isDeflecting = false;

// Escudo (Power-Up)
let hasShield = false;
let shieldHealth = 150;

function startGame() {
    isGameOver = false;
    score = 0;
    lastEventScore = 0;
    scoreElement.innerText = score;
    gameSpeed = 4;

    playerY = 0;
    playerVelocity = 0;
    playerX = 50;
    player.style.bottom = '40px';
    player.style.left = playerX + 'px';
    player.classList.remove('jumping');
    gameContainer.classList.add('running');
    gameContainer.classList.remove('meteor-shower');
    warningMsg.classList.add('hidden');
    isMeteorShower = false;
    isNightZone = false; // Reset zona noche
    gameContainer.classList.remove('night-zone'); // Quitar visuales de noche
    isDoublePoints = false;
    isDeflecting = false;
    player.classList.remove('deflecting');
    scoreElement.parentElement.classList.remove('double-points');
    scoreElement.parentElement.classList.remove('double-points');
    meteorShowerStartScore = 0;
    nextEventThreshold = 600;
    timeScale = 1;
    gameContainer.classList.remove('slow-mo');
    if (slowMotionTimerId) clearTimeout(slowMotionTimerId);
    if (doublePointsTimerId) clearTimeout(doublePointsTimerId);

    // Reset Escudo
    deactivateShield();

    // Clear obstacles
    obstacles.forEach(obs => obs.element.remove());
    obstacles = [];

    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');

    gameLoopId = requestAnimationFrame(gameLoop);
    scheduleNextObstacle();
}

function jump() {
    if (isJumping || isGameOver) return;
    isJumping = true;
    player.classList.add('jumping');
    playerVelocity = 15; // Initial jump force
}

function applyMovement() {
    if (isMovingLeft) {
        playerX -= playerLateralSpeed;
        player.style.setProperty('--dir', '1');
    }
    if (isMovingRight) {
        playerX += playerLateralSpeed;
        player.style.setProperty('--dir', '-1');
    }

    // Boundaries
    if (playerX < 0) playerX = 0;
    let maxRight = gameContainer.offsetWidth - 44;
    if (playerX > maxRight) playerX = maxRight;

    player.style.left = playerX + 'px';
}

function applyPhysics() {
    if (isJumping) {
        playerY += playerVelocity;
        playerVelocity -= gravity;

        if (playerY <= 0) {
            playerY = 0;
            isJumping = false;
            player.classList.remove('jumping');
            playerVelocity = 0;
        }
        player.style.bottom = (40 + playerY) + 'px';
    }
}

function checkEvent() {
    let diff = score - lastEventScore;

    // Mostrar aviso cuando faltan 40 puntos para la zona roja
    let warningThreshold = nextEventThreshold - 40;
    if (diff >= warningThreshold && diff < nextEventThreshold && !isMeteorShower) {
        warningMsg.classList.remove('hidden');
    } else {
        warningMsg.classList.add('hidden');
    }

    if (score > 0 && diff >= nextEventThreshold && !isMeteorShower) {
        startMeteorShower();
        lastEventScore = score;
    }

    // Nueva Zona Nocturna a los 1000 puntos
    if (score >= 1000 && !gameContainer.classList.contains('night-zone')) {
        gameContainer.classList.add('night-zone');
        // El cielo se vuelve oscuro y las tormentas comienzan
    }
}

function startMeteorShower() {
    isMeteorShower = true;
    meteorShowerStartScore = score;
    gameContainer.classList.add('meteor-shower');
    gameSpeed = 6; // Aumentar velocidad durante la lluvia de meteoritos

    // 30% de probabilidad de generar un reloj de ralentización
    if (Math.random() < 0.3) {
        setTimeout(spawnClock, 1500 + Math.random() * 2000);
    }

    // 18% de probabilidad de generar un escudo en la zona roja
    if (Math.random() < 0.18) {
        setTimeout(spawnShield, 1000 + Math.random() * 3000);
    }
}

function spawnShield() {
    if (isGameOver) return;

    const shieldEl = document.createElement('div');
    shieldEl.classList.add('obstacle');
    shieldEl.innerText = '🛡️';

    shieldEl.style.fontSize = '40px';
    shieldEl.style.lineHeight = '40px';
    shieldEl.style.width = '40px';
    shieldEl.style.height = '40px';

    let startX = gameContainer.offsetWidth + 50;
    let startY = 40;

    shieldEl.style.bottom = startY + 'px';
    shieldEl.style.left = startX + 'px';

    gameContainer.appendChild(shieldEl);

    obstacles.push({
        element: shieldEl,
        x: startX,
        y: startY,
        width: 40,
        height: 40,
        vy: 0,
        vxMultiplier: undefined,
        isStraight: false,
        isAsteroid: false,
        isClock: false,
        isShield: true
    });
}

function activateShield() {
    hasShield = true;
    shieldHealth = 100;
    shieldBar.style.width = '100%';
    shieldBarContainer.classList.remove('hidden');
    player.classList.add('shielded');

    if (shieldTimerId) clearTimeout(shieldTimerId);

    shieldTimerId = setTimeout(() => {
        deactivateShield();
    }, 10000); // 10 segundos de duración
}

function deactivateShield() {
    hasShield = false;
    shieldHealth = 0;
    shieldBarContainer.classList.add('hidden');
    player.classList.remove('shielded');
    if (shieldTimerId) clearTimeout(shieldTimerId);
}

function spawnClock() {
    if (isGameOver) return;

    const clockEl = document.createElement('div');
    clockEl.classList.add('obstacle');
    clockEl.innerText = '⏱️';

    clockEl.style.fontSize = '40px';
    clockEl.style.lineHeight = '40px';
    clockEl.style.width = '40px';
    clockEl.style.height = '40px';

    let startX = gameContainer.offsetWidth + 50; // Aparece desde la derecha
    let startY = 40; // En el suelo

    clockEl.style.bottom = startY + 'px';
    clockEl.style.left = startX + 'px';

    gameContainer.appendChild(clockEl);

    obstacles.push({
        element: clockEl,
        x: startX,
        y: startY,
        width: 40,
        height: 40,
        vy: 0, // No cae
        vxMultiplier: undefined, // Se mueve hacia la izquierda con la velocidad del entorno
        isStraight: false, // Permite el movimiento horizontal
        isAsteroid: false,
        isClock: true
    });
}

function activateSlowMotion() {
    timeScale = 0.3; // Reduce la velocidad al 30%
    gameContainer.classList.add('slow-mo');

    if (slowMotionTimerId) clearTimeout(slowMotionTimerId);

    slowMotionTimerId = setTimeout(() => {
        timeScale = 1;
        gameContainer.classList.remove('slow-mo');
    }, 4500); // 4.5 segundos de slow motion
}

function spawnStar() {
    if (isGameOver) return;

    const starEl = document.createElement('div');
    starEl.classList.add('obstacle');
    starEl.innerText = '⭐';

    starEl.style.fontSize = '40px';
    starEl.style.lineHeight = '40px';
    starEl.style.width = '40px';
    starEl.style.height = '40px';

    let startX = gameContainer.offsetWidth + 50;
    let startY = 40;

    starEl.style.bottom = startY + 'px';
    starEl.style.left = startX + 'px';

    gameContainer.appendChild(starEl);

    obstacles.push({
        element: starEl,
        x: startX,
        y: startY,
        width: 40,
        height: 40,
        vy: 0,
        vxMultiplier: undefined,
        isStraight: false,
        isAsteroid: false,
        isClock: false,
        isShield: false,
        isStar: true
    });
}

function activateDoublePoints() {
    isDoublePoints = true;
    scoreElement.parentElement.classList.add('double-points');

    if (doublePointsTimerId) clearTimeout(doublePointsTimerId);

    doublePointsTimerId = setTimeout(() => {
        isDoublePoints = false;
        scoreElement.parentElement.classList.remove('double-points');
    }, 12000); // 12 segundos de duración
}

function spawnDeflector() {
    if (isGameOver) return;
    
    const deflectEl = document.createElement('div');
    deflectEl.classList.add('obstacle');
    deflectEl.innerText = '🌀';
    
    deflectEl.style.fontSize = '40px';
    deflectEl.style.lineHeight = '40px';
    deflectEl.style.width = '40px';
    deflectEl.style.height = '40px';
    
    let startX = gameContainer.offsetWidth + 50; 
    let startY = 40; 
    
    deflectEl.style.bottom = startY + 'px';
    deflectEl.style.left = startX + 'px';
    
    gameContainer.appendChild(deflectEl);
    
    obstacles.push({
        element: deflectEl,
        x: startX,
        y: startY,
        width: 40,
        height: 40,
        vy: 0,
        vxMultiplier: undefined,
        isStraight: false,
        isAsteroid: false,
        isClock: false,
        isShield: false,
        isStar: false,
        isDeflector: true
    });
}

function activateDeflector() {
    isDeflecting = true;
    player.classList.add('deflecting');
    
    if (deflectTimerId) clearTimeout(deflectTimerId);
    
    deflectTimerId = setTimeout(() => {
        isDeflecting = false;
        player.classList.remove('deflecting');
    }, 4000); // 4 segundos de duración
}

function spawnObstacle() {
    if (isGameOver) return;

    const obstacleEl = document.createElement('div');
    obstacleEl.classList.add('obstacle');

    let startX, startY, vy;
    let hitboxWidth = 30;
    let hitboxHeight = 35;
    let isStraight = false;
    let isFromLeft = false;

    // Todos los obstáculos son asteroides ahora
    const isAsteroid = true;

    obstacleEl.innerText = '☄️';

    // 100% de meteoritos gigantes en zona roja, 30% en zona normal
    const isGiant = isMeteorShower || Math.random() > 0.7;
    if (isGiant) {
        obstacleEl.style.fontSize = '56px';
        obstacleEl.style.lineHeight = '60px';
        obstacleEl.style.width = '60px';
        obstacleEl.style.height = '60px';
        hitboxWidth = 45; // Hitbox más grande
        hitboxHeight = 50;
    }

    startY = 350 + Math.random() * 50; // Altura inicial

    let vxMultiplier = -1.3; // Por defecto hacia la izquierda

    if (isMeteorShower) {
        // En zona roja: Caen en diagonal de ambos lados con trayectorias totalmente aleatorias
        isFromLeft = Math.random() > 0.5;
        startY = 250 + Math.random() * 150; // Diferentes alturas

        if (isFromLeft) {
            // Vienen desde la izquierda
            startX = -50;
            vxMultiplier = 0.6 + Math.random() * 0.4; // Velocidad horizontal
            vy = 0.4 + Math.random() * 0.3; // Caída más lenta y suave
        } else {
            // Vienen desde la derecha
            startX = gameContainer.offsetWidth + 50;
            vxMultiplier = -(0.6 + Math.random() * 0.4); // Velocidad horizontal
            vy = 0.4 + Math.random() * 0.3; // Caída más lenta y suave
        }
        isStraight = false;
    } else {
        // Probabilidad de spawn de power-ups en zona normal
        const rand = Math.random();
        if (rand < 0.035) { // Probabilidad de escudo aumentada al 3.5%
            spawnShield();
            scheduleNextObstacle();
            return;
        }
        if (rand < 0.05) { // Probabilidad de Estrella reducida al 1.5% (0.05 - 0.035)
            spawnStar();
            scheduleNextObstacle();
            return;
        }
        if (rand < 0.065) { // 1.5% de probabilidad de Deflector (0.065 - 0.05)
            spawnDeflector();
            scheduleNextObstacle();
            return;
        }

        // Regreso a meteoritos diagonales desde la derecha
        startX = playerX + 150 + Math.random() * 250;
        vxMultiplier = -1.3;
        let ratioY = (startY - 40) / (startX - playerX);
        ratioY = ratioY * (0.8 + Math.random() * 0.2); // Caída muy rápida (verticalmente agresiva)
        vy = ratioY;
        isStraight = false;
    }

    // Aplicar rotación y espejado según la dirección para que la cola nunca mire abajo
    obstacleEl.style.transform = ''; // Reset
    if (isStraight) {
        obstacleEl.style.transform = 'rotate(45deg)'; // Cabeza abajo, cola arriba
    } else {
        if (vxMultiplier > 0) {
            // Viene de la izquierda, espejamos para que la cabeza apunte a la derecha
            obstacleEl.style.transform = 'scaleX(-1)';
        } else {
            // Viene de la derecha, el emoji ya apunta a la izquierda por defecto
            obstacleEl.style.transform = 'scaleX(1)';
        }
    }

    obstacleEl.style.bottom = startY + 'px';
    obstacleEl.style.left = startX + 'px';

    gameContainer.appendChild(obstacleEl);

    obstacles.push({
        element: obstacleEl,
        x: startX,
        y: startY,
        width: hitboxWidth,
        height: hitboxHeight,
        vy: vy,
        vxMultiplier: vxMultiplier,
        isStraight: isStraight,
        isAsteroid: isAsteroid
    });

    scheduleNextObstacle();
}

function scheduleNextObstacle() {
    if (isGameOver) return;
    // Frecuencia aumentada en la zona roja y ligeramente en la normal
    const baseTime = isMeteorShower ? 150 : 200;
    const randomTime = Math.random() * (isMeteorShower ? 200 : 400) + baseTime;
    obstacleTimerId = setTimeout(spawnObstacle, randomTime);
}

function updateObstacles() {
    let currentSpeed = gameSpeed * timeScale; // Aplicar slow motion a los obstáculos
    for (let i = 0; i < obstacles.length; i++) {
        let obs = obstacles[i];

        let speedMultiplier = obs.isAsteroid ? 1.3 : 1;

        if (obs.isStraight) {
            // Cae recto
            obs.y -= (currentSpeed * obs.vy * speedMultiplier);
        } else {
            // Movimiento diagonal independiente
            if (obs.vxMultiplier !== undefined) {
                obs.x += (currentSpeed * obs.vxMultiplier);
            } else {
                obs.x -= (currentSpeed * speedMultiplier);
            }
            // Caída vertical constante, no afectada por el multiplicador horizontal
            obs.y -= (currentSpeed * obs.vy * speedMultiplier);
        }
        
        // Efecto Deflector: Empuja los meteoritos lejos del jugador
        if (isDeflecting && obs.isAsteroid) {
            const dx = obs.x - playerX;
            const dy = obs.y - (40 + playerY);
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < 180) { // Radio de repulsión
                obs.x += (dx / dist) * 12;
                obs.y += (dy / dist) * 12;
            }
        }
        
        obs.element.style.left = obs.x + 'px';
        obs.element.style.bottom = obs.y + 'px';

        // Remove obstacles out of bounds
        if (obs.x < -100 || obs.x > gameContainer.offsetWidth + 100 || obs.y < -100) {
            obs.element.remove();
            obstacles.splice(i, 1);
            i--;

            if (obs.isAsteroid) {
                if (isMeteorShower) {
                    score += 5 * (isDoublePoints ? 2 : 1);
                } else {
                    score += 10 * (isDoublePoints ? 2 : 1);
                }

                scoreElement.innerText = score;

                // Increase speed slightly
                if (score > 10 && score % 100 === 0) {
                    gameSpeed += 0.2;
                }

                if (isMeteorShower && score - meteorShowerStartScore >= 120) {
                    isMeteorShower = false;
                    gameContainer.classList.remove('meteor-shower');
                    gameSpeed = 4; // Volver a velocidad normal
                }

                checkEvent();
            }
        } else {
            // Collision Detection only if still active
            if (checkCollision(obs)) {
                if (obs.isClock) {
                    // Tomar el reloj
                    obs.element.remove();
                    obstacles.splice(i, 1);
                    i--;
                    activateSlowMotion();
                } else if (obs.isShield) {
                    // Tomar el escudo
                    obs.element.remove();
                    obstacles.splice(i, 1);
                    i--;
                    activateShield();
                } else if (hasShield && obs.isAsteroid) {
                    // Protegido por el escudo
                    obs.element.remove();
                    obstacles.splice(i, 1);
                    i--;
                    shieldHealth -= 34; // 3 golpes aprox
                    if (shieldHealth < 0) shieldHealth = 0;
                    shieldBar.style.width = shieldHealth + '%';

                    if (shieldHealth <= 0) {
                        deactivateShield();
                    }
                } else if (obs.isStar) {
                    // Recoger estrella
                    obs.element.remove();
                    obstacles.splice(i, 1);
                    i--;
                    activateDoublePoints();
                } else if (obs.isDeflector) {
                    // Recoger deflector
                    obs.element.remove();
                    obstacles.splice(i, 1);
                    i--;
                    activateDeflector();
                } else {
                    gameOver();
                }
            }
        }
    }
}

function checkCollision(obs) {
    // Player dimensions - mucho más permisivo
    const playerWidth = 20;
    const playerHeight = 25;
    const playerLeft = playerX + 12;  // Centrado en el emoji
    const playerBottom = 40 + playerY + 5; // Ligeramente despegado del borde inferior

    // Obstacle dimensions - reducidos al centro del meteorito (ignora el fuego exterior)
    const obsWidth = obs.width - 15;
    const obsHeight = obs.height - 15;
    const obsLeft = obs.x + 7.5;
    const obsBottom = obs.y + 7.5;

    // Return true if collision occurs
    return (
        playerLeft < obsLeft + obsWidth &&
        playerLeft + playerWidth > obsLeft &&
        playerBottom < obsBottom + obsHeight &&
        playerBottom + playerHeight > obsBottom
    );
}

function gameOver() {
    isGameOver = true;
    gameContainer.classList.remove('running');
    gameContainer.classList.remove('meteor-shower');
    warningMsg.classList.add('hidden');
    cancelAnimationFrame(gameLoopId);
    clearTimeout(obstacleTimerId);

    finalScoreElement.innerText = score;
    gameOverScreen.classList.remove('hidden');
}

function gameLoop() {
    if (isGameOver) return;

    applyMovement();
    applyPhysics();
    updateObstacles();

    gameLoopId = requestAnimationFrame(gameLoop);
}

// Event Listeners
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        if (isGameOver && !startScreen.classList.contains('hidden')) {
            startGame();
        } else if (isGameOver && !gameOverScreen.classList.contains('hidden')) {
            startGame();
        } else {
            jump();
        }
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        isMovingLeft = true;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        isMovingRight = true;
    }
});

document.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        isMovingLeft = false;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        isMovingRight = false;
    }
});

document.addEventListener('mousedown', () => {
    if (isGameOver && !startScreen.classList.contains('hidden')) {
        startGame();
    } else if (isGameOver && !gameOverScreen.classList.contains('hidden')) {
        startGame();
    } else {
        jump();
    }
});

// Mobile support
document.addEventListener('touchstart', (e) => {
    e.preventDefault(); // prevent scrolling
    if (isGameOver && !startScreen.classList.contains('hidden')) {
        startGame();
    } else if (isGameOver && !gameOverScreen.classList.contains('hidden')) {
        startGame();
    } else {
        jump();
    }
}, { passive: false });

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// Botones Móviles
const btnLeft = document.getElementById('btn-left');
const btnRight = document.getElementById('btn-right');
const btnJump = document.getElementById('btn-jump');

btnLeft.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isMovingLeft = true;
});
btnLeft.addEventListener('touchend', (e) => {
    e.preventDefault();
    isMovingLeft = false;
});

btnRight.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isMovingRight = true;
});
btnRight.addEventListener('touchend', (e) => {
    e.preventDefault();
    isMovingRight = false;
});

btnJump.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (isGameOver) {
        if (!startScreen.classList.contains('hidden') || !gameOverScreen.classList.contains('hidden')) {
            startGame();
        }
    } else {
        jump();
    }
});
