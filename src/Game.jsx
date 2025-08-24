// src/Game.jsx
import React, { useEffect, useRef } from "react";
import Phaser from "phaser";
import './Game.css';

/**
 * 핵심 기능 및 변경사항
 * - 타입 역할 교체: GREEN(강공격자), RED(속도 사이클러), PURPLE(텔레포터)
 * - 전역 공격력 스케일 0.7 적용 (30% 하향)
 * - 초록 개체 사회적 거리두기 (최소 1mm 간격)
 * - RED 주기적 속도 사이클 (2초 보통 → 3초 230% 속도)
 * - 초록 개체 상한 20마리 제한
 * - 난이도별 스폰 비율 조정
 * - 스킬 쿨타임 시스템: Q(3초), R(2초), E(4초)
 */

// --------------------------- 튜닝 파라미터 ---------------------------
const SETTINGS = {
  SOUND: {
    RUN_VOLUME: 0.7,
    TELEPORT_VOLUME: 0.8,
    FAINT_VOLUME: 0.6,
    GLOBAL_VOLUME: 0.8
  },
  // 거리 변환
  METER: 48, // 1미터 = 48픽셀
  
  // 전역 공격력 스케일
  GLOBAL_ATTACK_SCALE: 0.7,
  
  // 플레이어 기본 설정
  PLAYER_SPEED: 300,
  PLAYER_MAX_HP: 100,
  DAMAGE_COOLDOWN_MS: 600,
  SURVIVE_MS: 60_000,
  MONSTER_SAFE_RADIUS: 140,
  
  // 몬스터 기본 속도
  S_BASE: 120, // 초록 기준 기본 속도
  
  // 초록 사회적 거리두기
  SOCIAL_DISTANCE: Math.max(1 * 48, 1), // 1미터 = 48픽셀
  RED_SOCIAL_DISTANCE: Math.max(20 * 48, 1),    // 빨강 전용 값
  PURPLE_SOCIAL_DISTANCE: Math.max(0.0015 * 48, 1),// 보라 전용 값

  // 최대 개체 수
  MAX_GREEN_COUNT: 20,   // 초록
  MAX_PURPLE_COUNT: 7,   // 보라

  // RED 속도 사이클 설정
  RED_NORMAL_PHASE_MS: 1250, 
  RED_BOOST_PHASE_MS: 2500,  
  RED_BOOST_MULTIPLIER: 2.2, 
  
  // 텔레포트 설정 (PURPLE용)
  TELEPORT_COOLDOWN_MS: 3000,
  TELEPORT_RADIUS: 200,
  
  // 플레이어 스킬 설정
  METERS_TO_PIXELS: 48,
  TELEPORT_MAX_DISTANCE: 5 * 48,
  SPEED_BOOST_DURATION: 3500,
  SPEED_BOOST_MULTIPLIER: 1.75,
  STUN_RADIUS: 5 * 48,
  STUN_DURATION: 3500,
  
  // 스킬 쿨타임 설정
  SKILL_COOLDOWNS: {
    TELEPORT: 3000,    // Q - 3초
    SPEED_BOOST: 2000, // R - 2초  
    AREA_STUN: 4000    // E - 4초
  }
  
};

// 이전 공격력 값 (역할 교체용)
// 새로운 공격력 값 (직접 설정)
// 새로운 공격력 값 (직접 설정)
const NEW_ATTACK_VALUES = {
  GREEN_ATK: 15,  // 초록 공격력
  RED_ATK: 7,     // 빨강 공격력  
  PURPLE_ATK: 10  // 보라 공격력
};

// 이전 공격력 값 (역할 교체용) - 호환성을 위해 유지
const OLD_ATTACK_VALUES = {
  OLD_GREEN_ATK: 20, // 그린 공격력
  OLD_RED_ATK: 10,   // 빨강 공격력  
  OLD_RED_TELEPORTER_ATK: 15 // 보라 공격력
};

// 새로운 공격력 계산 (전역 스케일 적용) - 호환성을 위해 유지
const calculateAttack = (oldValue) => Math.max(1, Math.floor(oldValue * SETTINGS.GLOBAL_ATTACK_SCALE));

// 몬스터 타입 정의 (역할 교체 적용)
// 기존 코드를 다음과 같이 수정
const MONSTER_TYPES = {
  GREEN: {
    texture: "monster_green",
    color: 0x00ff00,
    scale: 0.55,
    speed: SETTINGS.S_BASE,
    damage: NEW_ATTACK_VALUES.GREEN_ATK, // 15
    canTeleport: false,
    hasCycle: false,
    socialDistance: true
  },
  RED: {
    texture: "monster_red",
    color: 0xff0000,
    scale: 0.5,
    speed: SETTINGS.S_BASE,
    damage: NEW_ATTACK_VALUES.RED_ATK, // 7
    canTeleport: false,
    hasCycle: true,
    socialDistance: false
  },
  PURPLE: {
    texture: "monster_purple",
    color: 0x8000ff,
    scale: 0.6,
    speed: SETTINGS.S_BASE,
    damage: NEW_ATTACK_VALUES.PURPLE_ATK, // 10
    canTeleport: true,
    hasCycle: false,
    socialDistance: false
  }
};

// 난이도별 스폰 설정
const DIFFICULTY_CONFIGS = {
  EASY: {
    name: "하 (Easy)",
    color: "#66ff99",
    spawnRatios: {
      RED: 0.20,    // 20%
      GREEN: 0.80,  // 80%
      PURPLE: 0     // 0%
    },
    maxMonsters: 30,
    phases: [
      { timeThreshold: 40000, spawnInterval: 3000 },
      { timeThreshold: 20000, spawnInterval: 2000 },
      { timeThreshold: 0, spawnInterval: 1500 }
    ]
  },
  MEDIUM: {
    name: "중 (Medium)", 
    color: "#ffaa44",
    spawnRatios: {
      RED: 0.30,    // 30%
      GREEN: 0.60,  // 60%
      PURPLE: 0.10  // 10%
    },
    maxMonsters: 40,
    phases: [
      { timeThreshold: 40000, spawnInterval: 2500 },
      { timeThreshold: 20000, spawnInterval: 1500 },
      { timeThreshold: 0, spawnInterval: 1000 }
    ]
  },
  HARD: {
    name: "상 (Hard)",
    color: "#ff6666", 
    spawnRatios: {
      RED: 0.50,    // 50%
      GREEN: 0.35,  // 35%
      PURPLE: 0.15  // 15%
    },
    maxMonsters: 50,
    phases: [
      { timeThreshold: 40000, spawnInterval: 2000 },
      { timeThreshold: 20000, spawnInterval: 1500 },
      { timeThreshold: 0, spawnInterval: 1000 }
    ]
  }
};

// --------------------------- Menu Scene ---------------------------
class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
    this.selectedDifficulty = null;
    this.difficultyButtons = [];
    
    this.LAYOUT = {
  titleY: 0.08,
  subtitleY: 0.15,
  newFeaturesY: 0.23,
  difficultyStartY: 0.38,
  difficultySpacing: 120,
  skillY: 0.25,  // 25% 위치로 변경 (상단으로 이동)
  skillX: 0.75,  // 우측 75% 위치 추가
  instructionY: 0.88,
  shortcutY: 0.95
};
    this.BUTTON = {
      width: 380,
      height: 100
    };
  }

  create() {
    this.cameras.main.setBackgroundColor("#000000");
    this.createTexts();
    this.createDifficultyButtons();
    this.scale.on("resize", () => this.repositionElements());
  }

  createTexts() {
    const { width, height } = this.scale;

    // 타이틀
    this.titleText = this.add.text(width / 2, height * this.LAYOUT.titleY, "SURVIVAL GAME", {
      fontFamily: "sans-serif",
      fontSize: `${Math.round(height*0.08)}px`,
      color: "#ffffff",
      fontStyle: "bold"
    }).setOrigin(0.5);

    // 부제목
    this.subtitleText = this.add.text(width / 2, height * this.LAYOUT.subtitleY, "Enhanced Edition - 난이도를 선택하세요", {
      fontFamily: "sans-serif", 
      fontSize: `${Math.round(height*0.03)}px`,
      color: "#cccccc"
    }).setOrigin(0.5);

    // 스킬 설명
    // 스킬 설명 - 우측 상단 배치
// 스킬 설명 - 반응형 우측 상단 배치
const skillStr = "🎮 스킬 시스템\n(쿨타임 적용)\n\n🌀 Q:텔레포트\n(즉시 이동, 3초 쿨타임)\n\n ⚡R:스피드 부스트\n(3.5초간 속도 200%, 2초 쿨타임)\n\n💫 E:광역 스턴\n(3.5초간 주변 몬스터 기절,4초 쿨타임)";

// 화면 크기에 따른 동적 위치 계산
const skillX = Math.max(width * 0.75, width - 350); // 최소 350픽셀 여백 확보
const skillY = height * this.LAYOUT.skillY;
const fontSize = Math.max(12, Math.round(height * 0.018)); // 최소 12px 보장

this.skillText = this.add.text(skillX, skillY, skillStr, {
  fontFamily: "sans-serif",
  fontSize: `${fontSize}px`,
  color: "#88ccff",
  align: "right",
  lineSpacing: 8,
  wordWrap: { width: 300, useAdvancedWrap: true } // 텍스트 줄바꿈 추가
}).setOrigin(1, 0);

    // 게임 설명
    this.instructionText = this.add.text(width / 2, height * this.LAYOUT.instructionY, 
      "WASD 또는 방향키로 이동하여 1분간 생존하세요!", {
        fontFamily: "sans-serif",
        fontSize: `${Math.round(height*0.02)}px`,
        color: "#999999",
        align: "center"
      }).setOrigin(0.5);
  }

  createDifficultyButtons() {
    const { width, height } = this.scale;

    const btnW = this.BUTTON?.width ?? 380;
    const btnH = this.BUTTON?.height ?? 100;

    const bandTop    = Math.max(height * 0.28, height * (this.LAYOUT.subtitleY + 0.10));
    const bandBottom = Math.min(height * 0.65, height * (this.LAYOUT.instructionY - 0.12));

    const safeBandTop = Math.min(bandTop, bandBottom - 10);
    const safeBandBottom = Math.max(bandBottom, safeBandTop + 10);

    const keys = Object.keys(DIFFICULTY_CONFIGS);
    const N = keys.length;

    const bandHeight = safeBandBottom - safeBandTop;
    const minGap = Math.max(24, btnH * 1.25);
    let gap = (bandHeight - (N * btnH)) / (N - 1);

    if (!isFinite(gap) || gap < minGap) gap = minGap;

    const startY = safeBandTop + (btnH / 2);

    this.difficultyButtons.forEach(({ bg, text, ratioText }) => {
      bg?.destroy();
      text?.destroy();
      ratioText?.destroy?.();
    });
    this.difficultyButtons = [];

    keys.forEach((key, index) => {
      const config = DIFFICULTY_CONFIGS[key];
      const buttonY = startY + index * (btnH + gap);

      // 배경
      const buttonBg = this.add.graphics();
      const bgColor = 0x444444;
      const borderColor = parseInt(config.color.replace("#", "0x"));
      buttonBg.fillStyle(bgColor, 1);
      buttonBg.lineStyle(3, borderColor, 1);
      buttonBg.fillRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);
      buttonBg.strokeRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);

      // 텍스트(제목)
      const title = this.add.text(width/2, buttonY, config.name, {
        fontFamily: "sans-serif",
        fontSize: `${Math.round(height * 0.035)}px`,
        color: config.color,
        fontStyle: "bold",
        align: "center"
      }).setOrigin(0.5, 0.5);

      // 비율 라인
      const r = config.spawnRatios;
      const ratioStr = `🔴${Math.round(r.RED*100)}%  🟢${Math.round(r.GREEN*100)}%  🟣${Math.round(r.PURPLE*100)}%`;
      const ratioText = this.add.text(width/2, buttonY + 18, ratioStr, {
        fontFamily: "sans-serif",
        fontSize: `${Math.round(height * 0.022)}px`,
        color: "#aaaaaa"
      }).setOrigin(0.5);

      ratioText.setVisible(false);

      // 클릭 영역
      const hitArea = new Phaser.Geom.Rectangle(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH);
      buttonBg.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);

      // 호버
      buttonBg.on("pointerover", () => {
        buttonBg.clear();
        buttonBg.fillStyle(0x555555, 1);
        buttonBg.lineStyle(4, borderColor, 1);
        buttonBg.fillRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);
        buttonBg.strokeRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);
        title.setStyle({ fontSize: `${Math.round(height * 0.038)}px` });
      });
      buttonBg.on("pointerout", () => {
        buttonBg.clear();
        buttonBg.fillStyle(bgColor, 1);
        buttonBg.lineStyle(3, borderColor, 1);
        buttonBg.fillRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);
        buttonBg.strokeRoundedRect(width/2 - btnW/2, buttonY - btnH/2, btnW, btnH, 12);
        title.setStyle({ fontSize: `${Math.round(height * 0.035)}px` });
      });

      // 클릭
      buttonBg.on("pointerdown", () => {
        this.selectedDifficulty = key;
        this.startGame();
      });

      // 숫자키
      const keyCode = this.input.keyboard.addKey(`DIGIT_${index+1}`);
      keyCode.on("down", () => {
        this.selectedDifficulty = key;
        this.startGame();
      });

      this.difficultyButtons.push({ bg: buttonBg, text: title, ratioText, key, config });
    });
  }

  repositionElements() {
    this.children.removeAll();
    this.createTexts();
    this.createDifficultyButtons();
  }

  startGame() {
    const validDifficulty = this.selectedDifficulty && DIFFICULTY_CONFIGS[this.selectedDifficulty] 
      ? this.selectedDifficulty 
      : "EASY";
    console.log("선택된 난이도:", validDifficulty);
    this.scene.start("MainScene", { difficulty: validDifficulty });
  }
}

// --------------------------- Main Game Scene ---------------------------
class MainScene extends Phaser.Scene {
  constructor() {
    super("MainScene");
    this.player = null;
    this.monsters = null;
    this.cursors = null;

    this.playerHP = SETTINGS.PLAYER_MAX_HP;
    this.lastHitAt = 0;
    this.timeLeftMs = SETTINGS.SURVIVE_MS;
    
    // 난이도 관련
    this.difficulty = "EASY";
    this.difficultyConfig = null;
    this.currentSpawnInterval = 3000;
    this.currentPhaseIndex = 0;

    // UI
    this.hpBar = null;
    this.hpBarBg = null;
    this.timeBar = null;
    this.timeBarBg = null;
    this.hpText = null;
    this.timeText = null;
    this.difficultyText = null;

    // 상태
    this.gameOver = false;
    this.victory = false;
    
    // 스폰 관련
    this.spawnEvent = null;
    
    // 몬스터 타입별 그룹 관리
    this.greenMonsters = new Set();
    this.redMonsters = new Set();
    this.purpleMonsters = new Set();
    
    // 플레이어 스킬 시스템 (쿨타임 포함)
    this.playerSkills = {
      speedBoost: {
        active: false,
        endTime: 0,
        originalSpeed: SETTINGS.PLAYER_SPEED,
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.SPEED_BOOST
      },
      teleport: {
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.TELEPORT
      },
      areaStun: {
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.AREA_STUN
      }
    };
    
    this.skillUI = {};
    this.stunnedMonsters = new Map();
    
    // 텔레포트 상태
    this.teleportState = null;
  }

  init(data) {
    console.log("전달받은 데이터:", data);
    
    this.difficulty = data?.difficulty || "EASY";
    
    if (!DIFFICULTY_CONFIGS[this.difficulty]) {
      console.warn(`잘못된 난이도: ${this.difficulty}, EASY로 대체`);
      this.difficulty = "EASY";
    }
    
    this.difficultyConfig = DIFFICULTY_CONFIGS[this.difficulty];
    this.phases = this.difficultyConfig.phases || [];
    this.currentPhaseIndex = 0;
    this.currentSpawnInterval = this.phases[0]?.spawnInterval || 3000;
    
    console.log("초기화된 난이도:", this.difficulty);
    console.log("스폰 비율:", this.difficultyConfig.spawnRatios);
  }

  preload() {
  // 사운드 파일
  this.load.audio('run', 'assets/sounds/run.wav');
  this.load.audio('teleport', 'assets/sounds/teleport.wav');
  this.load.audio('faint', 'assets/sounds/faint.wav');

  // main_player.png를 spritesheet로 로드
  // ★ 중요한 부분: frameWidth / frameHeight는 실제 시트의 한 프레임 크기 값으로 맞춰야 합니다.
  // 보통 위/아래가 2행, 좌/우 5열로 되어 있고 프레임이 128x128이라면 아래처럼 적습니다.
 // preload()
// 경로는 public/assets/... 에 파일이 있는 경우 절대 경로로 쓰는 편이 안전합니다.
this.load.spritesheet('player_spritesheet', '/assets/main_player.png', {
  frameWidth: 630,   // 3150 / 5열
  frameHeight: 500,  // 1000 / 2행
  margin: 0,
  spacing: 0
});

// (디버그용으로 시트 전체 직접 띄워보려면 별도 키로 로드)
this.load.image('player_sheet_debug', '/assets/main_player.png');



  // 몬스터 텍스처 (기존 유지)
  if (!this.textures.exists("monster_green")) {
    this.add.graphics()
      .fillStyle(0x00ff00)
      .fillRect(0, 0, 34, 34)
      .generateTexture("monster_green", 34, 34);
  }
  if (!this.textures.exists("monster_red")) {
    this.add.graphics()
      .fillStyle(0xff0000)
      .fillRect(0, 0, 32, 32)
      .generateTexture("monster_red", 32, 32);
  }
  if (!this.textures.exists("monster_purple")) {
    this.add.graphics()
      .fillStyle(0x8000ff)
      .fillRect(0, 0, 38, 38)
      .generateTexture("monster_purple", 38, 38);
  }
}
  create() {
        // AudioContext 사용자 인터랙션 후 활성화
  this.soundsLoaded = false;
  this.initializeSounds();

  // 플레이어 생성 (spritesheet 사용)
  // 화면 가운데에 세로 기준(발 위치) 정렬하려면 origin을 (0.5, 1)로 설정
  this.player = this.physics.add.sprite(
    this.scale.width / 2,
    this.scale.height / 2,
    'player_spritesheet'
  )
  .setOrigin(0.5, 1)               // 발이 기준이 되게
  .setDisplaySize(120, 120)        // 화면에 크게 보이도록 (원하면 96, 140 등으로 조정)
  .setCollideWorldBounds(true);

  // 물리 바디(충돌박스)를 displaySize에 맞춰 조정
  // 넉넉하게 발쪽을 남겨두고 몸통 중심으로 잡음
  this.player.body.setSize(60, 80);  // 고정 크기로 설정
this.player.body.setOffset(30, 20); // 중앙 정렬

  // 애니메이션 생성 함수 호출
  this.createPlayerAnimations();

  // 초기 애니메이션
  this.player.play('player_idle');
  this.player.currentDirection = 'idle';
  this.player.isMoving = false;

  // 게임 상태 초기화 (기존 코드 그대로 유지)
  this.playerHP = SETTINGS.PLAYER_MAX_HP;
  this.timeLeftMs = SETTINGS.SURVIVE_MS;
    this.lastHitAt = 0;
    this.gameOver = false;
    this.victory = false;
    this.currentPhaseIndex = 0;
    this.currentSpawnInterval = this.difficultyConfig.phases[0].spawnInterval;
    
    // 몬스터 그룹 초기화
    this.greenMonsters.clear();
    this.redMonsters.clear();
    this.purpleMonsters.clear();
    this.stunnedMonsters.clear();

    // 플레이어 스킬 초기화 (쿨타임 포함)
    this.playerSkills = {
      speedBoost: { 
        active: false, 
        endTime: 0, 
        originalSpeed: SETTINGS.PLAYER_SPEED,
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.SPEED_BOOST
      },
      teleport: {
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.TELEPORT
      },
      areaStun: {
        lastUsed: 0,
        cooldown: SETTINGS.SKILL_COOLDOWNS.AREA_STUN
      }
    };

    // 텔레포트 상태 초기화
    this.teleportState = null;

    // 몬스터 그룹 생성
    this.monsters = this.physics.add.group({ runChildUpdate: true });

    // 월드/카메라 세팅
    this.cameras.main.setBackgroundColor("#000000");
    this.physics.world.setBounds(0, 0, this.scale.width, this.scale.height);

    // 입력 설정
    this.cursors = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      arrowUp: Phaser.Input.Keyboard.KeyCodes.UP,
      arrowDown: Phaser.Input.Keyboard.KeyCodes.DOWN,
      arrowLeft: Phaser.Input.Keyboard.KeyCodes.LEFT,
      arrowRight: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      teleport: Phaser.Input.Keyboard.KeyCodes.Q,
      speedBoost: Phaser.Input.Keyboard.KeyCodes.R,
      areaStun: Phaser.Input.Keyboard.KeyCodes.E
    });

    // 스킬 키 이벤트 등록
    this.cursors.teleport.on('down', () => this.useTeleport());
    this.cursors.speedBoost.on('down', () => this.useSpeedBoost());
    this.cursors.areaStun.on('down', () => this.useAreaStun());

    // 초기 스폰 이벤트 설정
    this.createSpawnEvent();

    // 플레이어-몬스터 충돌 처리
    // 이 코드가 있는지 확인하고, 없다면 추가
this.physics.add.overlap(this.player, this.monsters, (player, monster) => {
  this.onPlayerHit(monster);
});

    // 타이머 갱신
    this.timerTick = this.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => this.updateTimer(100),
    });

    // 스폰 간격 체크
    this.spawnIntervalChecker = this.time.addEvent({
        delay: 500,
        loop: true,
        callback: () => this.checkAndUpdateSpawnInterval(),
    });

    // UI 생성
    this.createUI();

    // 리사이즈 대응
    this.scale.on("resize", (gameSize) => this.onResize(gameSize));

    // ESC 키로 메뉴로 돌아가기
    const escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey.on('down', () => this.backToMenu());
  }
  
  createPlayerAnimations() {
  // 중복 생성 방지: 이미 존재하면 생성하지 않음
  if (!this.anims.exists('player_idle')) {
    this.anims.create({
      key: 'player_idle',
      frames: [{ key: 'player_spritesheet', frame: 0 }], // 보통 첫 프레임을 idle로 사용
      frameRate: 1,
      repeat: -1
    });
  }

  if (!this.anims.exists('player_walk')) {
    // 가로/아래 걸음(보통 시트 0~4)
    this.anims.create({
      key: 'player_walk',
      frames: this.anims.generateFrameNumbers('player_spritesheet', { start: 0, end: 4 }),
      frameRate: 8,
      repeat: -1
    });
  }

  if (!this.anims.exists('player_walk_up')) {
    // 위로 가는 애니메이션(보통 시트 5~9)
    this.anims.create({
      key: 'player_walk_up',
      frames: this.anims.generateFrameNumbers('player_spritesheet', { start: 5, end: 9 }),
      frameRate: 8,
      repeat: -1
    });
  }

  if (!this.anims.exists('player_skill')) {
    // 스킬 애니메이션 (임의로 6~8 사용 — 시트에 따라 조정)
    this.anims.create({
      key: 'player_skill',
      frames: this.anims.generateFrameNumbers('player_spritesheet', { start: 6, end: 8 }),
      frameRate: 12,
      repeat: 0
    });
  }
}
updatePlayerAnimation(moveX, moveY) {
  const isMoving = moveX !== 0 || moveY !== 0;
  let newDirection = 'idle';
  let shouldFlip = false;

  if (isMoving) {
    if (Math.abs(moveX) > Math.abs(moveY)) {
      if (moveX > 0) {
        newDirection = 'right';
        shouldFlip = false;
      } else {
        newDirection = 'left';
        shouldFlip = true;
      }
    } else {
      if (moveY < 0) newDirection = 'up';
      else newDirection = 'down';
    }
  }

  if (this.player.currentDirection !== newDirection || this.player.isMoving !== isMoving) {
    this.player.currentDirection = newDirection;
    this.player.isMoving = isMoving;

    // flip 설정
    this.player.setFlipX(shouldFlip);

    // 애니메이션 재생
    if (isMoving) {
      if (newDirection === 'up') {
        this.player.play('player_walk_up', true);
      } else {
        // down / left / right 모두 player_walk 재생, 좌우는 flipX로 처리
        this.player.play('player_walk', true);
      }
    } else {
      this.player.play('player_idle', true);
    }
  }
}
initializeSounds() {
  // 사용자 첫 인터랙션 시 사운드 활성화
  const enableAudio = () => {
    if (this.soundsLoaded) return;
    
    try {
      this.sound.context.resume().then(() => {
        this.sounds = {
          run: this.sound.add('run', { volume: SETTINGS.SOUND.RUN_VOLUME }),
          teleport: this.sound.add('teleport', { volume: SETTINGS.SOUND.TELEPORT_VOLUME }),
          faint: this.sound.add('faint', { volume: SETTINGS.SOUND.FAINT_VOLUME })
        };
        this.sound.volume = SETTINGS.SOUND.GLOBAL_VOLUME;
        this.soundsLoaded = true;
        
        console.log('오디오 컨텍스트 활성화됨');
      }).catch(error => {
        console.warn('오디오 컨텍스트 활성화 실패:', error);
      });
    } catch (error) {
      console.warn('사운드 초기화 오류:', error);
    }
  };

  // 키보드, 마우스 첫 인터랙션 감지
  this.input.keyboard.once('keydown', enableAudio);
  this.input.once('pointerdown', enableAudio);
}
  // ======================== 스킬 쿨타임 시스템 ========================

  isSkillReady(skillName) {
    const skill = this.playerSkills[skillName];
    if (!skill) return false;
    
    const currentTime = this.time.now;
    return currentTime >= skill.lastUsed + skill.cooldown;
  }

  getSkillCooldownProgress(skillName) {
    const skill = this.playerSkills[skillName];
    if (!skill) return 1;
    
    const currentTime = this.time.now;
    const timeSinceUsed = currentTime - skill.lastUsed;
    
    if (timeSinceUsed >= skill.cooldown) return 1;
    
    return timeSinceUsed / skill.cooldown;
  }

  useSkillWithCooldown(skillName, skillFunction) {
    if (this.gameOver || this.victory) return false;
    
    if (!this.isSkillReady(skillName)) {
      this.showCooldownMessage(skillName);
      return false;
    }
    
    const result = skillFunction.call(this);
    if (result !== false) {
      this.playerSkills[skillName].lastUsed = this.time.now;
      this.updateSkillUI();
    }
    
    return result;
  }

  showCooldownMessage(skillName) {
    const skill = this.playerSkills[skillName];
    const remainingTime = Math.ceil((skill.cooldown - (this.time.now - skill.lastUsed)) / 1000);
    
    const message = this.add.text(this.player.x, this.player.y - 60, 
      `${remainingTime}초 대기`, {
        fontFamily: "sans-serif",
        fontSize: "14px",
        color: "#ff6666",
        fontStyle: "bold"
      }).setOrigin(0.5);

    this.tweens.add({
      targets: message,
      y: message.y - 30,
      alpha: 0,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => message.destroy()
    });
  }

  // ======================== 몬스터 타입별 생성 및 관리 ========================

  // 스폰할 몬스터 타입 결정 (초록 상한 적용)
  determineMonsterType() {
    const ratios = this.difficultyConfig.spawnRatios;
    
    // 초록 개체 수 확인
    const greenCount = this.greenMonsters.size;
    
    // 초록이 상한에 도달했으면 재분배
    if (greenCount >= SETTINGS.MAX_GREEN_COUNT) {
      const remainingTotal = ratios.RED + ratios.PURPLE;
      if (remainingTotal <= 0) {
        return "RED";
      }
      
      // 남은 타입들로 정규화 재분배
      const normalizedRatios = {
        RED: ratios.RED / remainingTotal,
        PURPLE: ratios.PURPLE / remainingTotal
      };
      
      const rand = Math.random();
      return rand < normalizedRatios.RED ? "RED" : "PURPLE";
    }
    
    // 정상 스폰 (원래 비율)
    const rand = Math.random();
    if (rand < ratios.RED) return "RED";
    if (rand < ratios.RED + ratios.GREEN) return "GREEN";
    return "PURPLE";
  }

  // 몬스터 생성 함수 (타입별 특성 적용)
  createMonster(x, y, type) {
    const monsterType = MONSTER_TYPES[type];
    const monster = this.monsters.create(x, y, monsterType.texture);
    
    // 기본 속성 설정
    monster.setScale(monsterType.scale);
    monster.setTint(monsterType.color);
    monster.monsterType = type;
    monster.speed = monsterType.speed;
    monster.damage = monsterType.damage;
    monster.canTeleport = monsterType.canTeleport;
    monster.hasCycle = monsterType.hasCycle;
    monster.socialDistance = monsterType.socialDistance;
    
    // 타입별 특수 설정
    if (type === "GREEN") {
      this.greenMonsters.add(monster);
    } else if (type === "RED") {
      this.redMonsters.add(monster);
      this.initializeRedCycle(monster);
    } else if (type === "PURPLE") {
      this.purpleMonsters.add(monster);
      this.initializePurpleTeleporter(monster);
    }
    // 충돌 박스 설정 추가
monster.body.setSize(25, 25);  // 고정 크기
monster.body.setOffset(
  (monster.width - 25) / 2,
  (monster.height - 25) / 2
);
    return monster;
  }
  
  // RED 몬스터 사이클 초기화
  initializeRedCycle(monster) {
    monster.cycleStartTime = this.time.now;
    monster.isInBoostPhase = false;
    monster.currentSpeed = monster.speed; // 기본 속도로 시작
    
    // 빨간색 깜빡임 효과
    this.time.addEvent({
      delay: 400,
      loop: true,
      callback: () => {
        if (monster && monster.active) {
          const alpha = monster.isInBoostPhase ? (monster.alpha === 1 ? 0.8 : 1) : 1;
          monster.setAlpha(alpha);
        }
      }
    });
  }

  // RED 몬스터 속도 사이클 업데이트
  updateRedCycle(monster) {
    const currentTime = this.time.now;
    const cycleTime = currentTime - monster.cycleStartTime;
    
    if (!monster.isInBoostPhase) {
      // NORMAL_PHASE (2초)
      if (cycleTime >= SETTINGS.RED_NORMAL_PHASE_MS) {
        monster.isInBoostPhase = true;
        monster.cycleStartTime = currentTime;
        monster.currentSpeed = monster.speed * SETTINGS.RED_BOOST_MULTIPLIER;
        
        // 부스트 시각 효과
        monster.setTint(0xff4444); // 더 밝은 빨강
      }
    } else {
      // BOOST_PHASE (3초)
      if (cycleTime >= SETTINGS.RED_BOOST_PHASE_MS) {
        monster.isInBoostPhase = false;
        monster.cycleStartTime = currentTime;
        monster.currentSpeed = monster.speed;
        
        // 원래 색상으로 복원
        monster.setTint(0xff0000);
      }
    }
  }

  // PURPLE 몬스터 텔레포터 초기화
  initializePurpleTeleporter(monster) {
    monster.lastTeleportTime = 0;
    monster.teleportCooldown = SETTINGS.TELEPORT_COOLDOWN_MS;
    
    // 보라색 깜빡임 효과
    this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        if (monster && monster.active) {
          monster.setAlpha(monster.alpha === 1 ? 0.7 : 1);
        }
      }
    });
  }

  // 초록 몬스터 사회적 거리두기 적용
  applySocialDistancing() {
    const greenArray = Array.from(this.greenMonsters).filter(m => m.active);
    
    for (let i = 0; i < greenArray.length; i++) {
      for (let j = i + 1; j < greenArray.length; j++) {
        const m1 = greenArray[i];
        const m2 = greenArray[j];
        
        const distance = Phaser.Math.Distance.Between(m1.x, m1.y, m2.x, m2.y);
        
        if (distance < SETTINGS.SOCIAL_DISTANCE && distance > 0) {
          // 두 몬스터를 반씩 밀어내기
          const angle = Phaser.Math.Angle.Between(m1.x, m1.y, m2.x, m2.y);
          const pushDistance = (SETTINGS.SOCIAL_DISTANCE - distance) / 2;
          
          // m1을 뒤로, m2를 앞으로 밀기
          const pushX = Math.cos(angle) * pushDistance;
          const pushY = Math.sin(angle) * pushDistance;
          
          // 화면 경계 내에서만 이동
          const newM1X = Phaser.Math.Clamp(m1.x - pushX, 30, this.scale.width - 30);
          const newM1Y = Phaser.Math.Clamp(m1.y - pushY, 30, this.scale.height - 30);
          const newM2X = Phaser.Math.Clamp(m2.x + pushX, 30, this.scale.width - 30);
          const newM2Y = Phaser.Math.Clamp(m2.y + pushY, 30, this.scale.height - 30);
          
          m1.setPosition(newM1X, newM1Y);
          m2.setPosition(newM2X, newM2Y);
        }
      }
    }
  }

  // PURPLE 몬스터 순간이동 시도
  tryTeleportPurpleMonster(monster) {
    if (!monster.canTeleport || !monster.active) return;
    if (this.stunnedMonsters.has(monster)) return;
    
    const now = this.time.now;
    if (now - monster.lastTeleportTime < monster.teleportCooldown) return;
    
    const dist = Phaser.Math.Distance.Between(monster.x, monster.y, this.player.x, this.player.y);
    if (dist > SETTINGS.TELEPORT_RADIUS * 1.5) return;
    
    // 순간이동 위치 계산
    const angle = Math.random() * Math.PI * 2;
    const teleportDist = SETTINGS.TELEPORT_RADIUS * 0.7;
    
    const newX = this.player.x + Math.cos(angle) * teleportDist;
    const newY = this.player.y + Math.sin(angle) * teleportDist;
    
    const clampedX = Phaser.Math.Clamp(newX, 50, this.scale.width - 50);
    const clampedY = Phaser.Math.Clamp(newY, 50, this.scale.height - 50);
    
    // 순간이동 효과
    const teleportEffect = this.add.graphics();
    teleportEffect.fillStyle(0x8000ff, 0.8);
    teleportEffect.fillCircle(monster.x, monster.y, 30);
    
    monster.setPosition(clampedX, clampedY);
    monster.lastTeleportTime = now;
    
    const arrivalEffect = this.add.graphics();
    arrivalEffect.fillStyle(0x8000ff, 0.6);
    arrivalEffect.fillCircle(clampedX, clampedY, 35);
    
    this.time.delayedCall(300, () => {
      teleportEffect.destroy();
      arrivalEffect.destroy();
    });
    
    this.physics.moveToObject(monster, this.player, monster.speed * 1.2);
  }

  // 몬스터 제거 시 그룹에서도 제거
  removeMonsterFromGroups(monster) {
    if (monster.monsterType === "GREEN") {
      this.greenMonsters.delete(monster);
    } else if (monster.monsterType === "RED") {
      this.redMonsters.delete(monster);
    } else if (monster.monsterType === "PURPLE") {
      this.purpleMonsters.delete(monster);
    }
    this.stunnedMonsters.delete(monster);
  }

  // ======================== 플레이어 스킬 시스템 ========================

  useTeleport() {
    return this.useSkillWithCooldown('teleport', () => {
      if (!this.teleportState) this.initializeTeleportState();

      if (!this.teleportState.isActive) {
        this.startTeleportTargeting();
      } else {
        this.cancelTeleportTargeting();
      }
      return true;
    });
  }

  initializeTeleportState() {
    this.teleportState = {
      isActive: false,
      targetX: 0,
      targetY: 0,
      targetAngle: 0,
      distanceFromPlayer: 0,
      previewGraphics: null,
      targetGraphics: null,
      rangeGraphics: null,
      isSafePosition: true,
      lastMouseX: 0,
      lastMouseY: 0,
      cancelTimer: null
    };
  }

  startTeleportTargeting() {
    this.teleportState.isActive = true;
    this.teleportState.lastMouseX = this.input.activePointer.worldX;
    this.teleportState.lastMouseY = this.input.activePointer.worldY;

    this.calculateTeleportTarget();
    this.createTeleportVisuals();
    this.enableTeleportMouseTracking();

    this.teleportState.cancelTimer = this.time.delayedCall(5000, () => {
      this.cancelTeleportTargeting();
    });
  }

  calculateTeleportTarget() {
    const pointer = this.input.activePointer;
    let angle;

    const dx = pointer.worldX - this.player.x;
    const dy = pointer.worldY - this.player.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY);
    } else {
      const vel = this.player.body.velocity;
      angle = (vel.x === 0 && vel.y === 0) ? -Math.PI / 2 : Math.atan2(vel.y, vel.x);
    }

    this.teleportState.targetAngle = angle;
    this.teleportState.distanceFromPlayer = Phaser.Math.Clamp(
      Phaser.Math.Distance.Between(this.player.x, this.player.y, pointer.worldX, pointer.worldY),
      0,
      SETTINGS.TELEPORT_MAX_DISTANCE
    );

    this.teleportState.targetX = this.player.x + Math.cos(angle) * this.teleportState.distanceFromPlayer;
    this.teleportState.targetY = this.player.y + Math.sin(angle) * this.teleportState.distanceFromPlayer;

    this.validateAndAdjustTeleportTarget();
  }

  validateAndAdjustTeleportTarget() {
    const margin = 40;
    this.teleportState.targetX = Phaser.Math.Clamp(this.teleportState.targetX, margin, this.scale.width - margin);
    this.teleportState.targetY = Phaser.Math.Clamp(this.teleportState.targetY, margin, this.scale.height - margin);

    this.teleportState.isSafePosition = this.checkTeleportSafety(this.teleportState.targetX, this.teleportState.targetY);

    if (!this.teleportState.isSafePosition) {
      const safePos = this.findSafeTeleportPosition(this.teleportState.targetX, this.teleportState.targetY);
      if (safePos) {
        this.teleportState.targetX = safePos.x;
        this.teleportState.targetY = safePos.y;
        this.teleportState.isSafePosition = true;
      }
    }
  }

  checkTeleportSafety(x, y) {
    const safeDistance = 70;
    let isSafe = true;
    this.monsters.children.iterate(monster => {
      if (!monster.active) return;
      const dist = Phaser.Math.Distance.Between(x, y, monster.x, monster.y);
      if (dist < safeDistance) isSafe = false;
    });
    return isSafe;
  }

  findSafeTeleportPosition(originalX, originalY) {
    const searchRadius = 80;
    const angleSteps = 12;

    for (let radius = 30; radius <= searchRadius; radius += 20) {
      for (let i = 0; i < angleSteps; i++) {
        const angle = (i * Math.PI * 2) / angleSteps;
        const testX = originalX + Math.cos(angle) * radius;
        const testY = originalY + Math.sin(angle) * radius;

        const margin = 40;
        if (testX < margin || testX > this.scale.width - margin || testY < margin || testY > this.scale.height - margin) continue;

        if (this.checkTeleportSafety(testX, testY)) return { x: testX, y: testY };
      }
    }
    return null;
  }

  createTeleportVisuals() {
    this.teleportState.rangeGraphics = this.add.graphics();
    this.teleportState.rangeGraphics.lineStyle(2, 0x00ddff, 0.4);
    this.teleportState.rangeGraphics.strokeCircle(this.player.x, this.player.y, SETTINGS.TELEPORT_MAX_DISTANCE);

    this.teleportState.previewGraphics = this.add.graphics();
    this.teleportState.targetGraphics = this.add.graphics();
    this.updateTeleportVisuals();
  }

  updateTeleportVisuals() {
    if (!this.teleportState.isActive) return;

    const tState = this.teleportState;

    // rangeGraphics 갱신
    if (tState.rangeGraphics) {
      tState.rangeGraphics.clear();
      tState.rangeGraphics.lineStyle(2, 0x00ddff, 0.4);
      tState.rangeGraphics.strokeCircle(this.player.x, this.player.y, SETTINGS.TELEPORT_MAX_DISTANCE);
    }

    // previewGraphics 갱신
    const preview = tState.previewGraphics;
    const target = tState.targetGraphics;

    preview.clear();
    const lineColor = tState.isSafePosition ? 0x00ddff : 0xff4444;
    const lineAlpha = tState.isSafePosition ? 0.8 : 0.6;
    preview.lineStyle(3, lineColor, lineAlpha);
    preview.beginPath();
    preview.moveTo(this.player.x, this.player.y);
    preview.lineTo(tState.targetX, tState.targetY);
    preview.strokePath();

    // targetGraphics 갱신
    target.clear();
    if (tState.isSafePosition) {
      target.fillStyle(0x00ff88, 0.7);
      target.lineStyle(3, 0x00ddff, 1);
      this.drawHexagon(target, tState.targetX, tState.targetY, 25);

      const pulseRadius = 35 + Math.sin(this.time.now / 200) * 8;
      target.lineStyle(2, 0x00ddff, 0.5);
      target.strokeCircle(tState.targetX, tState.targetY, pulseRadius);
    } else {
      const size = 20;
      target.lineStyle(4, 0xff4444, 0.8);
      target.beginPath();
      target.moveTo(tState.targetX - size, tState.targetY - size);
      target.lineTo(tState.targetX + size, tState.targetY + size);
      target.moveTo(tState.targetX + size, tState.targetY - size);
      target.lineTo(tState.targetX - size, tState.targetY + size);
      target.strokePath();

      target.lineStyle(2, 0xff4444, 0.6);
      target.strokeCircle(tState.targetX, tState.targetY, 30);
    }
  }

  drawHexagon(graphics, x, y, radius) {
    graphics.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI * 2) / 6;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) graphics.moveTo(px, py);
      else graphics.lineTo(px, py);
    }
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }

  enableTeleportMouseTracking() {
    if (!this.teleportState) return;

    this.input.off('pointermove', this.handleTeleportMouseMove, this);
    this.input.off('pointerdown', this.handleTeleportMouseClick, this);

    this.input.on('pointermove', this.handleTeleportMouseMove, this);
    this.input.on('pointerdown', this.handleTeleportMouseClick, this);
  }

  handleTeleportMouseMove(pointer) {
    if (!this.teleportState || !this.teleportState.isActive) return;

    const minMoveDistance = 5;
    const moveDistance = Phaser.Math.Distance.Between(
      pointer.worldX, pointer.worldY,
      this.teleportState.lastMouseX || pointer.worldX,
      this.teleportState.lastMouseY || pointer.worldY
    );

    if (moveDistance < minMoveDistance) return;

    this.teleportState.lastMouseX = pointer.worldX;
    this.teleportState.lastMouseY = pointer.worldY;

    this.calculateTeleportTarget();
    this.updateTeleportVisuals();
  }

  handleTeleportMouseClick(pointer) {
    if (!this.teleportState || !this.teleportState.isActive) return;
    if (!pointer.leftButtonDown()) return;

    this.calculateTeleportTarget();
    this.executeTeleportToTarget();
  }

  // useTeleport() 함수에서 executeTeleport() 메서드 수정
executeTeleport(x, y) {
  if (!this.player || !this.player.body) return;

  // ✨ 텔레포트 애니메이션 재생
  this.player.play('player_skill');
  
  // 스킬 애니메이션 후 원래 상태로 복귀
  this.time.delayedCall(400, () => {
    if (this.player.isMoving) {
      this.updatePlayerAnimation(
        this.player.body.velocity.x > 0 ? 1 : this.player.body.velocity.x < 0 ? -1 : 0,
        this.player.body.velocity.y > 0 ? 1 : this.player.body.velocity.y < 0 ? -1 : 0
      );
    } else {
      this.player.play('player_idle');
    }
  });

  // 텔레포트 실행 시 teleport.wav 재생
  if (this.soundsLoaded && this.sounds && this.sounds.teleport) {
    this.sounds.teleport.play();
  }

  this.player.body.reset(x, y);
  this.player.x = x;
  this.player.y = y;

  // 텔레포트 효과
  const teleportEffect = this.add.graphics();
  teleportEffect.fillStyle(0x00ddff, 0.8);
  teleportEffect.fillCircle(x, y, 40);
  
  this.time.delayedCall(200, () => {
    teleportEffect.destroy();
  });
}

  executeTeleportToTarget() {
    const tState = this.teleportState;
    if (!tState.isActive) return;

    this.executeTeleport(tState.targetX, tState.targetY);
    this.cancelTeleportTargeting();
  }

  showTeleportFailMessage() {
    const tState = this.teleportState;
    const failText = this.add.text(
      tState.targetX, tState.targetY - 40,
      "위험한 위치!", { fontFamily: "sans-serif", fontSize: "16px", color: "#ff4444", fontStyle: "bold" }
    ).setOrigin(0.5);

    this.tweens.add({
      targets: failText,
      y: failText.y - 30,
      alpha: 0,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => failText.destroy()
    });

    this.cameras.main.shake(100, 0.008);
  }

  cancelTeleportTargeting() {
    if (!this.teleportState || !this.teleportState.isActive) return;

    this.teleportState.isActive = false;

    if (this.teleportState.previewGraphics) this.teleportState.previewGraphics.destroy();
    if (this.teleportState.targetGraphics) this.teleportState.targetGraphics.destroy();
    if (this.teleportState.rangeGraphics) this.teleportState.rangeGraphics.destroy();

    if (this.teleportState.cancelTimer) this.teleportState.cancelTimer.remove(false);

    this.input.off('pointermove', this.handleTeleportMouseMove, this);
    this.input.off('pointerdown', this.handleTeleportMouseClick, this);
  }

  // useSpeedBoost() 함수 수정
useSpeedBoost() {
  if (this.gameOver || this.victory) return false;
  
  if (!this.isSkillReady('speedBoost')) {
    this.showCooldownMessage('speedBoost');
    return false;
  }

  if (this.playerSkills.speedBoost.active) return false;

  // ✨ 스킬 애니메이션 재생
  this.player.play('player_skill');
  this.time.delayedCall(300, () => {
    if (this.player.isMoving) {
      this.updatePlayerAnimation(
        this.player.body.velocity.x > 0 ? 1 : this.player.body.velocity.x < 0 ? -1 : 0,
        this.player.body.velocity.y > 0 ? 1 : this.player.body.velocity.y < 0 ? -1 : 0
      );
    } else {
      this.player.play('player_idle');
    }
  });

  // R 키 스킬 사용 시 run.wav 재생
  if (this.sounds && this.sounds.run) {
    this.sounds.run.play();
  }

  this.playerSkills.speedBoost.active = true;
  this.playerSkills.speedBoost.endTime = this.time.now + SETTINGS.SPEED_BOOST_DURATION;

  this.player.setTint(0xff4444);
  this.createSpeedBoostEffect();

  this.time.delayedCall(SETTINGS.SPEED_BOOST_DURATION, () => {
    this.endSpeedBoost();
  });
  
  return true;
}

  createSpeedBoostEffect() {
    const trailEffect = this.add.graphics();
    let trailAlpha = 0.8;

    const trailEvent = this.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!this.playerSkills.speedBoost.active) {
          trailEvent.remove();
          return;
        }

        trailEffect.clear();
        trailEffect.fillStyle(0xff4444, trailAlpha);
        trailEffect.fillCircle(this.player.x, this.player.y, 25);
        
        trailAlpha = Math.max(0.1, trailAlpha * 0.9);
      }
    });

    const auraEffect = this.add.graphics();
    let auraRadius = 60;
    let auraGrowing = true;

    const auraEvent = this.time.addEvent({
      delay: 100,
      loop: true,
      callback: () => {
        if (!this.playerSkills.speedBoost.active) {
          auraEvent.remove();
          auraEffect.destroy();
          return;
        }

        auraEffect.clear();
        auraEffect.lineStyle(3, 0xff6666, 0.4);
        auraEffect.strokeCircle(this.player.x, this.player.y, auraRadius);
        
        if (auraGrowing) {
          auraRadius += 2;
          if (auraRadius > 80) auraGrowing = false;
        } else {
          auraRadius -= 2;
          if (auraRadius < 60) auraGrowing = true;
        }
      }
    });

    this.time.delayedCall(SETTINGS.SPEED_BOOST_DURATION + 200, () => {
      trailEffect.destroy();
      auraEffect.destroy();
    });
  }

  endSpeedBoost() {
  this.playerSkills.speedBoost.active = false;
  this.playerSkills.speedBoost.lastUsed = this.time.now; // 스킬 끝날 때 쿨타임 시작!
  this.player.clearTint();
  this.updateSkillUI();
}

  useAreaStun() {
  return this.useSkillWithCooldown('areaStun', () => {
    // ✨ 스킬 애니메이션 재생
    this.player.play('player_skill');
    this.time.delayedCall(400, () => {
      if (this.player.isMoving) {
        this.updatePlayerAnimation(
          this.player.body.velocity.x > 0 ? 1 : this.player.body.velocity.x < 0 ? -1 : 0,
          this.player.body.velocity.y > 0 ? 1 : this.player.body.velocity.y < 0 ? -1 : 0
        );
      } else {
        this.player.play('player_idle');
      }
    });

    // E 키 스킬 사용 시 faint.wav 재생
    if (this.sounds && this.sounds.faint) {
      this.sounds.faint.play();
    }
    
    const currentTime = this.time.now;
    const stunEndTime = currentTime + SETTINGS.STUN_DURATION;

    let stunnedCount = 0;
    this.monsters.children.iterate((monster) => {
      if (!monster.active) return;
      
      const distance = Phaser.Math.Distance.Between(
        this.player.x, this.player.y,
        monster.x, monster.y
      );
      
      if (distance <= SETTINGS.STUN_RADIUS) {
        this.stunMonster(monster, stunEndTime);
        stunnedCount++;
      }
    });

    if (stunnedCount > 0) {
      this.createAreaStunEffect();
      this.cameras.main.shake(300, 0.015);
    }
    
    return true;
  });
}
createPlayerMovementEffects() {
  // 이동 시 발자국 효과
  if (this.player.isMoving && Math.random() < 0.3) {
    const footstep = this.add.graphics();
    footstep.fillStyle(0x888888, 0.3);
    footstep.fillCircle(
      this.player.x + (Math.random() - 0.5) * 20,
      this.player.y + 20,
      3
    );
    
    this.time.delayedCall(1000, () => {
      footstep.destroy();
    });
  }
}
  stunMonster(monster, endTime) {
    if (this.stunnedMonsters.has(monster)) {
      const stunData = this.stunnedMonsters.get(monster);
      stunData.endTime = Math.max(stunData.endTime, endTime);
      return;
    }

    const originalVelocity = {
      x: monster.body.velocity.x,
      y: monster.body.velocity.y
    };

    monster.setVelocity(0, 0);
    monster.setAngularVelocity(0);

    this.stunnedMonsters.set(monster, {
      endTime: endTime,
      originalVelocity: originalVelocity
    });

    this.createMonsterStunEffect(monster, endTime);
  }

  createMonsterStunEffect(monster, endTime) {
    const stunEffect = this.add.graphics();
    let effectAlpha = 0.8;

    const effectEvent = this.time.addEvent({
      delay: 200,
      loop: true,
      callback: () => {
        if (!monster.active || this.time.now >= endTime) {
          effectEvent.remove();
          stunEffect.destroy();
          return;
        }

        stunEffect.clear();
        stunEffect.fillStyle(0xffff44, effectAlpha);
        stunEffect.lineStyle(2, 0xffdd00, 1);
        
        const starX = monster.x;
        const starY = monster.y - 40;
        const starSize = 15;
        
        stunEffect.beginPath();
        for (let i = 0; i < 5; i++) {
          const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
          const x = starX + Math.cos(angle) * starSize;
          const y = starY + Math.sin(angle) * starSize;
          
          if (i === 0) stunEffect.moveTo(x, y);
          else stunEffect.lineTo(x, y);
          
          const innerAngle = angle + Math.PI / 5;
          const innerX = starX + Math.cos(innerAngle) * (starSize * 0.5);
          const innerY = starY + Math.sin(innerAngle) * (starSize * 0.5);
          stunEffect.lineTo(innerX, innerY);
        }
        stunEffect.closePath();
        stunEffect.fillPath();
        stunEffect.strokePath();

        effectAlpha = effectAlpha > 0.3 ? effectAlpha * 0.95 : 0.8;
      }
    });
  }

  createAreaStunEffect() {
    const waveEffect = this.add.graphics();
    let waveRadius = 50;
    const maxRadius = SETTINGS.STUN_RADIUS;

    const waveEvent = this.time.addEvent({
      delay: 30,
      loop: true,
      callback: () => {
        if (waveRadius > maxRadius + 50) {
          waveEvent.remove();
          waveEffect.destroy();
          return;
        }

        waveEffect.clear();
        const alpha = Math.max(0, 1 - (waveRadius - 50) / (maxRadius));
        waveEffect.lineStyle(8, 0xffff44, alpha);
        waveEffect.strokeCircle(this.player.x, this.player.y, waveRadius);
        
        waveRadius += 15;
      }
    });

    const explosionEffect = this.add.graphics();
    explosionEffect.fillStyle(0xffff44, 0.6);
    explosionEffect.fillCircle(this.player.x, this.player.y, 30);
    
    this.time.delayedCall(200, () => {
      explosionEffect.destroy();
    });
  }

  updateStunnedMonsters() {
    const currentTime = this.time.now;
    
    this.stunnedMonsters.forEach((stunData, monster) => {
      if (currentTime >= stunData.endTime || !monster.active) {
        this.stunnedMonsters.delete(monster);
      }
    });
  }

  // ======================== 스폰 및 게임 로직 ========================

  createSpawnEvent() {
    if (this.spawnEvent) {
      this.spawnEvent.remove(false);
    }

    this.spawnEvent = this.time.addEvent({
      delay: this.currentSpawnInterval,
      loop: true,
      callback: () => this.spawnMonster(),
    });
  }

  checkAndUpdateSpawnInterval() {
    if (this.gameOver || this.victory) return;

    const phases = this.difficultyConfig.phases;
    let targetPhaseIndex = 0;
    
    for (let i = 0; i < phases.length; i++) {
      if (this.timeLeftMs > phases[i].timeThreshold) {
        targetPhaseIndex = i;
        break;
      }
      targetPhaseIndex = i;
    }

    if (targetPhaseIndex !== this.currentPhaseIndex) {
      this.currentPhaseIndex = targetPhaseIndex;
      const newInterval = phases[targetPhaseIndex].spawnInterval;
      
      if (newInterval !== this.currentSpawnInterval) {
        this.currentSpawnInterval = newInterval;
        this.createSpawnEvent();
        
        console.log(`스폰 간격 변경: ${newInterval}ms (${(newInterval/1000).toFixed(1)}초마다)`);
      }
    }
  }

  spawnMonster() {
    if (this.gameOver || this.victory) return;

    const w = this.scale.width;
    const h = this.scale.height;

    const side = Phaser.Math.Between(0, 3);
    let x = 0, y = 0;

    if (side === 0) { x = Phaser.Math.Between(0, w); y = -20; }
    else if (side === 1) { x = w + 20; y = Phaser.Math.Between(0, h); }
    else if (side === 2) { x = Phaser.Math.Between(0, w); y = h + 20; }
    else { x = -20; y = Phaser.Math.Between(0, h); }

    const dist = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y);
    if (dist < SETTINGS.MONSTER_SAFE_RADIUS) {
      return this.spawnMonster();
    }

    const monsterType = this.determineMonsterType();
    const m = this.createMonster(x, y, monsterType); 
    m.setCollideWorldBounds(false);

    // 최초 방향 설정
    this.physics.moveToObject(m, this.player, m.speed);
    m.setAngularVelocity(Phaser.Math.Between(-80, 80));
  }

  onPlayerHit(monster) {
  console.log("충돌 감지됨!", monster.monsterType, "데미지:", monster.damage); // 디버그용
  
  const now = this.time.now;
  if (now - this.lastHitAt < SETTINGS.DAMAGE_COOLDOWN_MS) {
    console.log("쿨타임 중"); // 디버그용
    return;
  }
  this.lastHitAt = now;

  const damage = monster.damage;
  console.log("이전 HP:", this.playerHP, "데미지:", damage); // 디버그용
  this.playerHP = Math.max(0, this.playerHP - damage);
  console.log("새 HP:", this.playerHP); // 디버그용
  
  // 몬스터를 뒤로 밀어내기 (10px)
  const pushDistance = 10;
  const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, monster.x, monster.y);
  const pushX = Math.cos(angle) * pushDistance;
  const pushY = Math.sin(angle) * pushDistance;
  
  // 화면 경계 내에서만 이동
  const newX = Phaser.Math.Clamp(monster.x + pushX, 30, this.scale.width - 30);
  const newY = Phaser.Math.Clamp(monster.y + pushY, 30, this.scale.height - 30);
  monster.setPosition(newX, newY);
  
  // 몬스터 타입별 특별 효과
  if (monster.monsterType === "GREEN") {
    this.flashPlayer(0x00ff88);
    this.cameras.main.shake(250, 0.025);
  } else if (monster.monsterType === "PURPLE") {
    this.flashPlayer(0xaa44ff);
    this.cameras.main.shake(200, 0.02);
  } else {
    this.flashPlayer();
  }
  
  this.updateHPUI();

  if (this.playerHP <= 0) {
    this.doGameOver();
  }
}

  flashPlayer(color = 0xff4444) {
  // 원래 색상 저장
  const originalTint = this.player.tint;
  
  if (this.playerSkills.speedBoost.active) {
    this.player.setTint(0xff0000);
  } else {
    this.player.setTint(color);
  }
  
  // 피격 애니메이션 효과 제거 (커지는 효과 제거)
  // this.tweens.add({ ... }) 부분 주석처리 또는 삭제
  
  this.time.delayedCall(120, () => {
    if (this.playerSkills.speedBoost.active) {
      this.player.setTint(0xff4444);
    } else {
      this.player.clearTint();
    }
  });
}

  updateTimer(deltaMs) {
    if (this.gameOver || this.victory) return;

    this.timeLeftMs = Math.max(0, this.timeLeftMs - deltaMs);
    this.updateTimeUI();

    if (this.timeLeftMs <= 0) {
      this.doVictory();
    }
  }

  doGameOver() {
    this.gameOver = true;
    this.cleanupEvents();
    this.physics.pause();

    this.endSpeedBoost();
    this.stunnedMonsters.clear();

    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.7);
    overlay.fillRect(0, 0, this.scale.width, this.scale.height);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 - 50, "GAME OVER", {
        fontFamily: "sans-serif",
        fontSize: "64px",
        color: "#ff4d4d",
        fontStyle: "bold"
      })
      .setOrigin(0.5);

    // 최종 스코어 표시
    const finalStats = `난이도: ${this.difficultyConfig.name}\n` +
                      `🟢 GREEN: ${calculateAttack(OLD_ATTACK_VALUES.OLD_RED_ATK)} 공격력\n` +
                      `🔴 RED: ${calculateAttack(OLD_ATTACK_VALUES.OLD_GREEN_ATK)} 공격력\n` +
                      `🟣 PURPLE: ${calculateAttack(OLD_ATTACK_VALUES.OLD_RED_TELEPORTER_ATK)} 공격력`;

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 20, finalStats, {
        fontFamily: "sans-serif",
        fontSize: "18px",
        color: "#cccccc",
        align: "center",
        lineSpacing: 4
      })
      .setOrigin(0.5);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 100, "R: 재시작 | ESC: 메뉴로", {
        fontFamily: "sans-serif",
        fontSize: "20px",
        color: "#cccccc",
      })
      .setOrigin(0.5);

    const rKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    rKey.once("down", () => this.scene.restart({ difficulty: this.difficulty }));
    
    const escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey.once("down", () => this.backToMenu());
  }

  doVictory() {
    this.victory = true;
    this.cleanupEvents();
    this.physics.pause();

    this.endSpeedBoost();
    this.stunnedMonsters.clear();

    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.7);
    overlay.fillRect(0, 0, this.scale.width, this.scale.height);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 - 50, "VICTORY!", {
        fontFamily: "sans-serif",
        fontSize: "64px",
        color: "#66ff99",
        fontStyle: "bold"
      })
      .setOrigin(0.5);

    const victoryStats = `${this.difficultyConfig.name} 클리어!\n` +
                        `생존한 몬스터 수: 🟢${this.greenMonsters.size} 🔴${this.redMonsters.size} 🟣${this.purpleMonsters.size}\n` +
                        `전역 공격력 스케일: ${SETTINGS.GLOBAL_ATTACK_SCALE} (30% 감소)`;

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 20, victoryStats, {
        fontFamily: "sans-serif",
        fontSize: "18px",
        color: "#cccccc",
        align: "center",
        lineSpacing: 6
      })
      .setOrigin(0.5);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 100, "R: 재시작 | ESC: 메뉴로", {
        fontFamily: "sans-serif",
        fontSize: "20px",
        color: "#cccccc",
      })
      .setOrigin(0.5);

    const rKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    rKey.once("down", () => this.scene.restart({ difficulty: this.difficulty }));
    
    const escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey.once("down", () => this.backToMenu());
  }

  cleanupEvents() {
  this.timerTick?.remove(false);
  this.spawnEvent?.remove(false);
  this.spawnIntervalChecker?.remove(false);
  
  // 사운드 정리
  if (this.sounds) {
    Object.values(this.sounds).forEach(sound => {
      if (sound && sound.isPlaying) {
        sound.stop();
      }
    });
  }
  
  this.greenMonsters.clear();
  this.redMonsters.clear();
  this.purpleMonsters.clear();
  this.stunnedMonsters.clear();
  
  // 텔레포트 상태 정리
  if (this.teleportState && this.teleportState.isActive) {
    this.cancelTeleportTargeting();
  }
}
playSound(soundName) {
  try {
    if (this.sounds && this.sounds[soundName] && !this.sounds[soundName].isPlaying) {
      this.sounds[soundName].play();
    }
  } catch (error) {
    console.warn(`사운드 재생 실패: ${soundName}`, error);
  }
}
  backToMenu() {
    this.cleanupEvents();
    this.scene.start("MenuScene");
  }

  // ======================== UI 시스템 ========================

  createUI() {
    // HP 바
    this.hpBarBg = this.add.graphics();
    this.hpBar = this.add.graphics();
    this.hpText = this.add.text(16, 14, "", {
      fontFamily: "sans-serif",
      fontSize: "16px",
      color: "#ffffff",
    });

    // 타임 바
    this.timeBarBg = this.add.graphics();
    this.timeBar = this.add.graphics();
    this.timeText = this.add.text(this.scale.width / 2, 14, "", {
      fontFamily: "sans-serif",
      fontSize: "16px",
      color: "#ffffff",
    }).setOrigin(0.5, 0);

    // 난이도 및 상태 표시
    this.difficultyText = this.add.text(this.scale.width - 16, 14, "", {
      fontFamily: "sans-serif",
      fontSize: "16px",
      color: this.difficultyConfig.color,
      fontStyle: "bold"
    }).setOrigin(1, 0);

    // 스킬 UI
    this.createSkillUI();

    this.layoutUI();
    this.updateHPUI();
    this.updateTimeUI();
    this.updateDifficultyUI();
  }

  createSkillUI() {
    const skillY = this.scale.height - 80;
    const skillSpacing = 120;
    const skillStartX = this.scale.width / 2 - skillSpacing;

    // 텔레포트 스킬
    this.skillUI.teleport = {
      bg: this.add.graphics(),
      icon: this.add.text(skillStartX, skillY, "Q", {
        fontFamily: "sans-serif",
        fontSize: "24px",
        color: "#00ddff",
        fontStyle: "bold"
      }).setOrigin(0.5),
      label: this.add.text(skillStartX, skillY + 25, "텔레포트", {
        fontFamily: "sans-serif", 
        fontSize: "12px",
        color: "#aaaaaa"
      }).setOrigin(0.5),
      cooldownBar: this.add.graphics(),
      cooldownText: this.add.text(skillStartX, skillY - 15, "", {
        fontFamily: "sans-serif",
        fontSize: "10px",
        color: "#ffffff"
      }).setOrigin(0.5)
    };

    // 스피드 부스트 스킬
    this.skillUI.speedBoost = {
      bg: this.add.graphics(),
      icon: this.add.text(skillStartX + skillSpacing, skillY, "R", {
        fontFamily: "sans-serif",
        fontSize: "24px",
        color: "#ff4444",
        fontStyle: "bold"
      }).setOrigin(0.5),
      label: this.add.text(skillStartX + skillSpacing, skillY + 25, "스피드", {
        fontFamily: "sans-serif",
        fontSize: "12px", 
        color: "#aaaaaa"
      }).setOrigin(0.5),
      cooldownBar: this.add.graphics(),
      cooldownText: this.add.text(skillStartX + skillSpacing, skillY - 15, "", {
        fontFamily: "sans-serif",
        fontSize: "10px",
        color: "#ffffff"
      }).setOrigin(0.5)
    };

    // 광역 스턴 스킬
    this.skillUI.areaStun = {
      bg: this.add.graphics(),
      icon: this.add.text(skillStartX + skillSpacing * 2, skillY, "E", {
        fontFamily: "sans-serif",
        fontSize: "24px",
        color: "#ffff44",
        fontStyle: "bold"
      }).setOrigin(0.5),
      label: this.add.text(skillStartX + skillSpacing * 2, skillY + 25, "스턴", {
        fontFamily: "sans-serif",
        fontSize: "12px",
        color: "#aaaaaa"
      }).setOrigin(0.5),
      cooldownBar: this.add.graphics(),
      cooldownText: this.add.text(skillStartX + skillSpacing * 2, skillY - 15, "", {
        fontFamily: "sans-serif",
        fontSize: "10px",
        color: "#ffffff"
      }).setOrigin(0.5)
    };
  }

  layoutUI() {
    const w = this.scale.width;
    const h = this.scale.height;
    
    const hpX = 16;
    const hpY = 40;
    const hpW = Math.min(260, w * 0.25);
    const hpH = 18;

    const tW = Math.min(400, w * 0.4);
    const tH = 12;
    const tX = (w - tW) / 2;
    const tY = 16 + 24;

    // HP 바 배경
    this.hpBarBg.clear();
    this.hpBarBg.fillStyle(0x333333, 1);
    this.hpBarBg.fillRoundedRect(hpX - 2, hpY - 2, hpW + 4, hpH + 4, 6);

    this.hpBar.clear();
    this.hpText.setPosition(hpX, hpY - 22);

    // 타임 바 배경
    this.timeBarBg.clear();
    this.timeBarBg.fillStyle(0x333333, 1);
    this.timeBarBg.fillRoundedRect(tX - 2, tY - 2, tW + 4, tH + 4, 6);

    this.timeBar.clear();

    // 난이도 텍스트 위치 업데이트
    this.difficultyText.setPosition(w - 16, 14);

    // 스킬 UI 레이아웃 업데이트
    this.updateSkillUILayout();

    // UI 데이터 저장
    this._ui = { hpX, hpY, hpW, hpH, tX, tY, tW, tH };
  }

  updateSkillUILayout() {
    if (!this.skillUI.teleport) return;

    const skillY = this.scale.height - 80;
    const skillSpacing = 120;
    const skillStartX = this.scale.width / 2 - skillSpacing;
    const skillSize = 40;

    const skillMappings = [
      { name: 'teleport', key: 'teleport' },
      { name: 'speedBoost', key: 'speedBoost' },
      { name: 'areaStun', key: 'areaStun' }
    ];

    skillMappings.forEach((skillMapping, index) => {
      const skill = this.skillUI[skillMapping.name];
      const x = skillStartX + (skillSpacing * index);
      
      skill.icon.setPosition(x, skillY);
      skill.label.setPosition(x, skillY + 25);
      skill.cooldownText.setPosition(x, skillY - 15);
      
      skill.bg.clear();
      
      // 스킬 상태에 따른 색상 결정
      let bgColor = 0x333333;
      let borderColor = 0x666666;
      let iconAlpha = 1;
      
      const isReady = this.isSkillReady(skillMapping.key);
      const isActive = skillMapping.key === 'speedBoost' && this.playerSkills.speedBoost.active;
      
      if (!isReady) {
        // 쿨타임 중
        bgColor = 0x222222;
        borderColor = 0x444444;
        iconAlpha = 0.4;
        skill.icon.setAlpha(iconAlpha);
        
        // 쿨타임 진행률 계산
        const progress = this.getSkillCooldownProgress(skillMapping.key);
        const remainingTime = Math.ceil((this.playerSkills[skillMapping.key].cooldown * (1 - progress)) / 1000);
        skill.cooldownText.setText(`${remainingTime}s`);
        
        // 쿨타임 진행 바
        skill.cooldownBar.clear();
        skill.cooldownBar.fillStyle(0xff6666, 0.8);
        const barWidth = skillSize * progress;
        skill.cooldownBar.fillRect(x - skillSize/2, skillY + skillSize/2 - 4, barWidth, 4);
        
      } else if (isActive) {
        // 활성화 중 (스피드 부스트)
        bgColor = 0x553333;
        borderColor = 0xff4444;
        skill.icon.setAlpha(1);
        skill.cooldownText.setText("활성");
        skill.cooldownBar.clear();
        
      } else {
        // 사용 가능
        skill.icon.setAlpha(1);
        skill.cooldownText.setText("");
        skill.cooldownBar.clear();
      }
      
      skill.bg.fillStyle(bgColor, 0.8);
      skill.bg.lineStyle(2, borderColor, 1);
      skill.bg.fillRoundedRect(x - skillSize/2, skillY - skillSize/2, skillSize, skillSize, 8);
      skill.bg.strokeRoundedRect(x - skillSize/2, skillY - skillSize/2, skillSize, skillSize, 8);
    });
  }

  updateSkillUI() {
    this.updateSkillUILayout();
  }

  updateHPUI() {
    if (!this._ui) return;
    const { hpX, hpY, hpW, hpH } = this._ui;
    const ratio = Phaser.Math.Clamp(this.playerHP / SETTINGS.PLAYER_MAX_HP, 0, 1);

    this.hpBar.clear();
    let color;
    if (ratio > 0.6) color = 0x66ff99;
    else if (ratio > 0.3) color = 0xffaa44;
    else color = 0xff6666;

    this.hpBar.fillStyle(color, 1);
    this.hpBar.fillRoundedRect(hpX, hpY, hpW * ratio, hpH, 6);

    this.hpText.setText(`HP: ${this.playerHP} / ${SETTINGS.PLAYER_MAX_HP}`);
  }

  updateTimeUI() {
    if (!this._ui) return;
    const { tX, tY, tW, tH } = this._ui;
    const ratio = Phaser.Math.Clamp(this.timeLeftMs / SETTINGS.SURVIVE_MS, 0, 1);

    this.timeBar.clear();
    
    let timeColor;
    if (ratio > 0.5) timeColor = 0x99ccff;
    else if (ratio > 0.25) timeColor = 0xffcc66;
    else timeColor = 0xff9999;
    
    this.timeBar.fillStyle(timeColor, 1);
    this.timeBar.fillRoundedRect(tX, tY, tW * ratio, tH, 6);

    const seconds = Math.ceil(this.timeLeftMs / 1000);
    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");
    this.timeText.setText(`TIME: ${mm}:${ss}`);
    this.timeText.setPosition(this.scale.width / 2, tY - 24);
  }

  updateDifficultyUI() {
  const intervalSec = (this.currentSpawnInterval / 1000).toFixed(1);
  const ratios = this.difficultyConfig.spawnRatios;
  
  let statusText = `${this.difficultyConfig.name}\n스폰: ${intervalSec}초`;
  statusText += `\n🟢${this.greenMonsters.size}/${SETTINGS.MAX_GREEN_COUNT}`;
  statusText += ` 🔴${this.redMonsters.size} 🟣${this.purpleMonsters.size}`;
  
  // 새로운 공격력 정보 표시
  statusText += `\n🟢ATK:${NEW_ATTACK_VALUES.GREEN_ATK}`;
  statusText += ` 🔴ATK:${NEW_ATTACK_VALUES.RED_ATK}`;
  statusText += ` 🟣ATK:${NEW_ATTACK_VALUES.PURPLE_ATK}`;
    
    // 쿨타임 정보 추가
    const skillStatus = [];
    if (!this.isSkillReady('teleport')) {
      const remaining = Math.ceil((this.playerSkills.teleport.cooldown - (this.time.now - this.playerSkills.teleport.lastUsed)) / 1000);
      skillStatus.push(`Q:${remaining}s`);
    }
    if (!this.isSkillReady('speedBoost')) {
      const remaining = Math.ceil((this.playerSkills.speedBoost.cooldown - (this.time.now - this.playerSkills.speedBoost.lastUsed)) / 1000);
      skillStatus.push(`R:${remaining}s`);
    }
    if (!this.isSkillReady('areaStun')) {
      const remaining = Math.ceil((this.playerSkills.areaStun.cooldown - (this.time.now - this.playerSkills.areaStun.lastUsed)) / 1000);
      skillStatus.push(`E:${remaining}s`);
    }
    
    if (skillStatus.length > 0) {
      statusText += `\n쿨타임: ${skillStatus.join(' ')}`;
    }
    
    this.difficultyText.setText(statusText);
  }

  onResize(gameSize) {
    const { width, height } = gameSize;
    this.cameras.main.setSize(width, height);
    this.physics.world.setBounds(0, 0, width, height);

    this.layoutUI();
    this.updateHPUI();
    this.updateTimeUI();
    this.updateDifficultyUI();

    if (this.player) {
      this.player.x = Phaser.Math.Clamp(this.player.x, 0, width);
      this.player.y = Phaser.Math.Clamp(this.player.y, 0, height);
    }
  }

  // ======================== 메인 업데이트 루프 ========================

  update() {
  if (this.gameOver || this.victory) return;

  // 플레이어 이동 (스피드 부스트 적용)
  const baseSpeed = SETTINGS.PLAYER_SPEED;
  const currentSpeed = this.playerSkills.speedBoost.active 
    ? baseSpeed * SETTINGS.SPEED_BOOST_MULTIPLIER 
    : baseSpeed;
  
  this.player.setVelocity(0);
  
  let moveX = 0, moveY = 0;
  
  if (this.cursors.left.isDown || this.cursors.arrowLeft.isDown) moveX = -1;
  if (this.cursors.right.isDown || this.cursors.arrowRight.isDown) moveX = 1;
  if (this.cursors.up.isDown || this.cursors.arrowUp.isDown) moveY = -1;
  if (this.cursors.down.isDown || this.cursors.arrowDown.isDown) moveY = 1;
  
  // ✨ 애니메이션 업데이트 추가
  this.updatePlayerAnimation(moveX, moveY);
  
  if (moveX !== 0 && moveY !== 0) {
    const diagonalSpeed = currentSpeed / Math.sqrt(2);
    this.player.setVelocity(moveX * diagonalSpeed, moveY * diagonalSpeed);
  } else {
    this.player.setVelocity(moveX * currentSpeed, moveY * currentSpeed);
  }

  // 나머지 update 코드는 그대로 유지...
  this.updateStunnedMonsters();
  this.applySocialDistancing();

  if (this.teleportState && this.teleportState.isActive) {
    this.updateTeleportVisuals();
  }

  // 몬스터 AI 업데이트 코드도 그대로 유지
  this.monsters.children.iterate((m) => {
    // 기존 몬스터 AI 코드 그대로 유지
    if (!m.active) return;
    
    if (this.stunnedMonsters.has(m)) {
      m.setVelocity(0, 0);
      m.setAngularVelocity(0);
      return;
    }
    
    if (m.monsterType === "RED" && m.hasCycle) {
      this.updateRedCycle(m);
    }
    
    if (m.monsterType === "PURPLE" && m.canTeleport) {
      this.tryTeleportPurpleMonster(m);
    }
    
    const dist = Phaser.Math.Distance.Between(m.x, m.y, this.player.x, this.player.y);
    let adjustedSpeed;

    if (m.monsterType === "RED") {
      adjustedSpeed = m.currentSpeed;
    } else {
      const speedMultiplier = Math.min(1.5, Math.max(0.8, 200 / dist));
      adjustedSpeed = m.speed * speedMultiplier;
    }

    this.physics.moveToObject(m, this.player, adjustedSpeed);
    
    if (dist > Math.max(this.scale.width, this.scale.height) * 1.5) {
      this.removeMonsterFromGroups(m);
      m.destroy();
    }
  });
  
  this.updateDifficultyUI();
  this.updateSkillUI();
}
}

// --------------------------- React Wrapper ---------------------------
export default function Game() {
  const phaserRef = useRef(null);

  useEffect(() => {
    if (phaserRef.current) return;

    const config = {
      type: Phaser.AUTO,
      parent: "phaser-root",
      backgroundColor: "#000000",
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: window.innerWidth,
        height: window.innerHeight,
      },
     physics: {
  default: "arcade",
  arcade: { 
    debug: true,  // 디버그 모드로 변경해서 충돌박스 확인
    gravity: { y: 0 }
  },
},
      scene: [MenuScene, MainScene]
    };

    phaserRef.current = new Phaser.Game(config);

    return () => {
      phaserRef.current?.destroy(true);
      phaserRef.current = null;
    };
  }, []);

  return (
    <div
      id="phaser-root"
      style={{
        width: "100vw",
        height: "100vh",
        margin: 0,
        padding: 0,
        overflow: "hidden",
        backgroundColor: "#000000"
      }}
    />
  );
}

