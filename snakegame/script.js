const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gridSize = 20;

function resizeCanvas() {
    const maxSide = Math.min(window.innerWidth * 0.9, 600);
    const side = Math.max(gridSize, Math.floor(maxSide / gridSize) * gridSize);
    canvas.width = side;
    canvas.height = side;
    if (window.game && typeof window.game.adjustForResize === 'function') {
        const cols = canvas.width / gridSize;
        const rows = canvas.height / gridSize;
        window.game.adjustForResize(cols, rows);
        window.game.draw();
    }
}

window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', resizeCanvas);


const UI = (() => {
    const currentScoreElement = document.getElementById('current-score');
    const highScoreElement = document.getElementById('high-score');
    const gamesPlayedElement = document.getElementById('games-played');
    const classicModeBtn = document.getElementById('classic-mode');
    const noWallsModeBtn = document.getElementById('no-walls-mode');
    const obstaclesModeBtn = document.getElementById('obstacles-mode');
    const startText = document.querySelector('.start-text');

    const gameOverModal = document.getElementById('gameOverModal');
    const modalCurrentScore = document.getElementById('modal-current-score');
    const modalTimeTaken = document.getElementById('modal-time-taken');
    const modalHighScore = document.getElementById('modal-high-score');
    const restartButton = document.getElementById('restartButton');

    return {
        updateDashboard: (score, highScore, gamesPlayed) => {
            currentScoreElement.textContent = score;
            highScoreElement.textContent = highScore;
            gamesPlayedElement.textContent = gamesPlayed;
        },
        showStartText: (show) => {
            startText.style.display = show ? 'block' : 'none';
        },
        updateModeButtons: (currentMode) => {
            [classicModeBtn, noWallsModeBtn, obstaclesModeBtn].forEach(btn => btn.classList.remove('active'));
            if (currentMode === 'classic') classicModeBtn.classList.add('active');
            else if (currentMode === 'no-walls') noWallsModeBtn.classList.add('active');
            else if (currentMode === 'obstacles') obstaclesModeBtn.classList.add('active');
        },
        bindModeButtons: (gameInstance) => {
            classicModeBtn.addEventListener('click', () => {
                gameInstance.setCurrentMode('classic');
                gameInstance.initGame();
            });
            noWallsModeBtn.addEventListener('click', () => {
                gameInstance.setCurrentMode('no-walls');
                gameInstance.initGame();
            });
            obstaclesModeBtn.addEventListener('click', () => {
                gameInstance.setCurrentMode('obstacles');
                gameInstance.initGame();
            });
        },
        showGameOverModal: (score, timeTaken, highScore, onRestart) => {
            modalCurrentScore.textContent = score;
            modalTimeTaken.textContent = `${timeTaken}s`;
            modalHighScore.textContent = highScore;
            gameOverModal.style.display = 'flex';
            restartButton.onclick = null;
            restartButton.onclick = () => {
                gameOverModal.style.display = 'none';
                onRestart();
            };
        },
        hideGameOverModal: () => {
            gameOverModal.style.display = 'none';
        }
    };
})();

class Game {
    constructor() {
        this.snake = [{ x: 10, y: 10 }];
        this.food = {};
        this.dx = 0;
        this.dy = 0;
        this.score = 0;
        this.gameOver = false;
        this.gameInterval = null;
        this.gameSpeed = 150;
        this.currentMode = 'classic';
        this.obstacles = [];
        this.startTime = 0;
        this.elapsedTime = 0;

        this.highScore = localStorage.getItem('snakeHighScore') ? parseInt(localStorage.getItem('snakeHighScore')) : 0;
        this.gamesPlayed = localStorage.getItem('snakeGamesPlayed') ? parseInt(localStorage.getItem('snakeGamesPlayed')) : 0;

        UI.updateDashboard(this.score, this.highScore, this.gamesPlayed);
        UI.updateModeButtons(this.currentMode);
        UI.bindModeButtons(this);
        document.addEventListener('keydown', this.handleKeyPress.bind(this));

        this._touchStart = null;
        canvas.addEventListener('touchstart', (e) => {
            const t = e.touches[0];
            this._touchStart = { x: t.clientX, y: t.clientY };
        }, { passive: true });
        canvas.addEventListener('touchend', (e) => {
            if (!this._touchStart) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - this._touchStart.x;
            const dy = t.clientY - this._touchStart.y;
            const absX = Math.abs(dx);
            const absY = Math.abs(dy);
            const threshold = 30;
            if (Math.max(absX, absY) < threshold) return;
            if (absX > absY) {
                if (dx > 0) this.setDirectionFromInput(1, 0);
                else this.setDirectionFromInput(-1, 0);
            } else {
                if (dy > 0) this.setDirectionFromInput(0, 1);
                else this.setDirectionFromInput(0, -1);
            }
            this._touchStart = null;
        }, { passive: true });
    }

    setCurrentMode(mode) {
        this.currentMode = mode;
        UI.updateModeButtons(this.currentMode);
    }

    initGame() {
        this.snake = [{ x: 10, y: 10 }];
        this.dx = 0;
        this.dy = 0;
        this.score = 0;
        this.gameOver = false;
        this.gameSpeed = 150;
        this.elapsedTime = 0;
        this.startTime = 0;

        UI.updateDashboard(this.score, this.highScore, this.gamesPlayed);
        UI.showStartText(true);
        this.generateFood();
        if (this.currentMode === 'obstacles') {
            this.generateObstacles();
        } else {
            this.obstacles = [];
        }
        this.draw();
        clearInterval(this.gameInterval);
        this.gameInterval = null;
        UI.hideGameOverModal();
    }

    startGame() {
        if (this.dx === 0 && this.dy === 0) return;
        if (this.gameInterval) clearInterval(this.gameInterval);

        UI.showStartText(false);
        this.gamesPlayed++;
        localStorage.setItem('snakeGamesPlayed', this.gamesPlayed);
        UI.updateDashboard(this.score, this.highScore, this.gamesPlayed);

        this.startTime = Date.now();
        this.gameInterval = setInterval(this.gameLoop.bind(this), this.gameSpeed);
    }

    gameLoop() {
        if (this.gameOver) {
            clearInterval(this.gameInterval);
            this.gameInterval = null;
            return;
        }

        this.clearCanvas();
        this.moveSnake();
        this.drawFood();
        this.drawSnake();
        if (this.currentMode === 'obstacles') {
            this.drawObstacles();
        }

        if (this.checkCollision()) {
            this.gameOver = true;
            clearInterval(this.gameInterval);
            this.gameInterval = null;

            this.elapsedTime = Math.floor((Date.now() - this.startTime) / 1000);

            if (this.score > this.highScore) {
                this.highScore = this.score;
                localStorage.setItem('snakeHighScore', this.highScore);
            }
            UI.updateDashboard(this.score, this.highScore, this.gamesPlayed);

            UI.showGameOverModal(this.score, this.elapsedTime, this.highScore, this.initGame.bind(this));
            return;
        }

        const head = this.snake[0];
        if (head.x === this.food.x && head.y === this.food.y) {
            this.score++;
            UI.updateDashboard(this.score, this.highScore, this.gamesPlayed);
            this.generateFood();
            if (this.gameSpeed > 50) {
                this.gameSpeed -= 5;
                clearInterval(this.gameInterval);
                this.gameInterval = setInterval(this.gameLoop.bind(this), this.gameSpeed);
            }
        } else {
            this.snake.pop();
        }
    }

    clearCanvas() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    drawRect(x, y, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * gridSize, y * gridSize, gridSize, gridSize);
        ctx.strokeStyle = '#333';
        ctx.strokeRect(x * gridSize, y * gridSize, gridSize, gridSize);
    }

    drawSnake() {
        this.snake.forEach(segment => this.drawRect(segment.x, segment.y, 'blue'));
    }

    drawFood() {
        this.drawRect(this.food.x, this.food.y, 'red');
    }

    drawObstacles() {
        this.obstacles.forEach(obstacle => this.drawRect(obstacle.x, obstacle.y, 'gray'));
    }

    draw() {
        this.clearCanvas();
        this.drawFood();
        this.drawSnake();
        if (this.currentMode === 'obstacles') {
            this.drawObstacles();
        }
    }

    generateFood() {
        let newFoodX, newFoodY;
        let collisionWithSnake, collisionWithObstacles;

        do {
            newFoodX = Math.floor(Math.random() * (canvas.width / gridSize));
            newFoodY = Math.floor(Math.random() * (canvas.height / gridSize));

            collisionWithSnake = this.snake.some(segment => segment.x === newFoodX && segment.y === newFoodY);
            collisionWithObstacles = this.obstacles.some(obstacle => obstacle.x === newFoodX && obstacle.y === newFoodY);

        } while (collisionWithSnake || collisionWithObstacles);

        this.food = { x: newFoodX, y: newFoodY };
    }

    adjustForResize(cols, rows) {
        this.snake = this.snake.map(seg => ({ x: Math.max(0, Math.min(cols - 1, seg.x)), y: Math.max(0, Math.min(rows - 1, seg.y)) }));
        
        if (!this.food || this.food.x >= cols || this.food.y >= rows) {
            this.generateFood();
        }
        
        if (this.obstacles && this.obstacles.length) {
            this.obstacles = this.obstacles.filter(o => o.x < cols && o.y < rows);
            if (this.currentMode === 'obstacles' && this.obstacles.length === 0) this.generateObstacles();
        }
    }

    setDirectionFromInput(newDx, newDy) {
        if (this.gameOver) {
            this.initGame();
            this.dx = newDx;
            this.dy = newDy;
            this.startGame();
            return;
        }
        if ((newDx === -this.dx && newDy === -this.dy) || (newDx === this.dx && newDy === this.dy)) return;
        if (newDx !== 0 || newDy !== 0) {
            this.dx = newDx;
            this.dy = newDy;
            if (!this.gameInterval) this.startGame();
        }
    }

    generateObstacles() {
        this.obstacles = [];
        const numObstacles = 5;
        for (let i = 0; i < numObstacles; i++) {
            let newObstacleX, newObstacleY;
            let collisionWithSnake, collisionWithFood, collisionWithOtherObstacles;

            do {
                newObstacleX = Math.floor(Math.random() * (canvas.width / gridSize));
                newObstacleY = Math.floor(Math.random() * (canvas.height / gridSize));

                collisionWithSnake = this.snake.some(segment => segment.x === newObstacleX && segment.y === newObstacleY);
                collisionWithFood = (this.food.x === newObstacleX && this.food.y === newObstacleY);
                collisionWithOtherObstacles = this.obstacles.some(obstacle => obstacle.x === newObstacleX && obstacle.y === newObstacleY);

            } while (collisionWithSnake || collisionWithFood || collisionWithOtherObstacles);
            this.obstacles.push({ x: newObstacleX, y: newObstacleY });
        }
    }

    moveSnake() {
        const head = { x: this.snake[0].x + this.dx, y: this.snake[0].y + this.dy };

        if (this.currentMode === 'no-walls') {
            if (head.x < 0) head.x = canvas.width / gridSize - 1;
            if (head.x >= canvas.width / gridSize) head.x = 0;
            if (head.y < 0) head.y = canvas.height / gridSize - 1;
            if (head.y >= canvas.height / gridSize) head.y = 0;
        }

        this.snake.unshift(head);
    }

    checkCollision() {
        const head = this.snake[0];

        if (this.currentMode !== 'no-walls') {
            if (head.x < 0 || head.x >= canvas.width / gridSize ||
                head.y < 0 || head.y >= canvas.height / gridSize) {
                return true;
            }
        }

        for (let i = 1; i < this.snake.length; i++) {
            if (head.x === this.snake[i].x && head.y === this.snake[i].y) {
                return true;
            }
        }

        if (this.currentMode === 'obstacles') {
            for (let i = 0; i < this.obstacles.length; i++) {
                if (head.x === this.obstacles[i].x && head.y === this.obstacles[i].y) {
                    return true;
                }
            }
        }
        return false;
    }

    handleKeyPress(e) {
        let newDx = this.dx;
        let newDy = this.dy;

        switch (e.key) {
            case 'ArrowUp':
            case 'w':
                if (this.dy !== 1) { newDx = 0; newDy = -1; }
                break;
            case 'ArrowDown':
            case 's':
                if (this.dy !== -1) { newDx = 0; newDy = 1; }
                break;
            case 'ArrowLeft':
            case 'a':
                if (this.dx !== 1) { newDx = -1; newDy = 0; }
                break;
            case 'ArrowRight':
            case 'd':
                if (this.dx !== -1) { newDx = 1; newDy = 0; }
                break;
            default:
                return;
        }

        if (this.gameOver) {
            this.initGame();
            this.dx = newDx;
            this.dy = newDy;
            this.startGame();
            return;
        }

        if ((newDx !== this.dx || newDy !== this.dy) && (newDx !== 0 || newDy !== 0)) {
            this.dx = newDx;
            this.dy = newDy;
            if (!this.gameInterval) {
                this.startGame();
            }
        }
    }
}

const game = new Game();
window.game = game;
resizeCanvas();
game.initGame();