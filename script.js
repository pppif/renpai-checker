/**
 * 連敗チェッカー - メインスクリプト
 *
 * 機能:
 *   - 勝ち/負け入力による連勝・連敗管理
 *   - 3連敗で赤画面発動
 *   - 1勝2敗パターンが3回連続で赤画面発動
 *   - 5分クールダウンタイマー
 *   - localStorage による状態永続化
 */

'use strict';

// ========================================
// 状態管理
// ========================================
const state = {
  currentLoseStreak: 0,
  currentWinStreak: 0,
  maxLoseStreak: 0,
  totalGames: 0,
  totalWins: 0,
  recentMatches: [],    // 直近最大9件の履歴 ('W' or 'L')
  patternCount: 0,      // 1勝2敗パターン連続回数
  isRedMode: false,
  cooldownEndTime: null  // タイムスタンプ (ms) or null
};

// ========================================
// DOM要素
// ========================================
const els = {
  loseStreakValue: document.getElementById('lose-streak-value'),
  winStreakValue: document.getElementById('win-streak-value'),
  maxLoseStreakValue: document.getElementById('max-lose-streak-value'),
  totalGamesValue: document.getElementById('total-games-value'),
  winRateValue: document.getElementById('win-rate-value'),
  matchButtons: document.getElementById('match-buttons'),
  btnWin: document.getElementById('btn-win'),
  btnLose: document.getElementById('btn-lose'),
  redModeArea: document.getElementById('red-mode-area'),
  btnQuit: document.getElementById('btn-quit'),
  cooldownArea: document.getElementById('cooldown-area'),
  cooldownTimer: document.getElementById('cooldown-timer'),
  btnReset: document.getElementById('btn-reset'),
  resetArea: document.getElementById('reset-area')
};

let cooldownInterval = null;

// ========================================
// localStorage 操作
// ========================================

/** 状態をlocalStorageに保存 */
function saveState() {
  const data = {
    currentLoseStreak: state.currentLoseStreak,
    currentWinStreak: state.currentWinStreak,
    maxLoseStreak: state.maxLoseStreak,
    totalGames: state.totalGames,
    totalWins: state.totalWins,
    recentMatches: state.recentMatches,
    patternCount: state.patternCount,
    isRedMode: state.isRedMode,
    cooldownEndTime: state.cooldownEndTime
  };
  localStorage.setItem('renpaiChecker', JSON.stringify(data));
}

/** localStorageから状態を復元 */
function loadState() {
  const raw = localStorage.getItem('renpaiChecker');
  if (!raw) return;

  try {
    const data = JSON.parse(raw);
    state.currentLoseStreak = data.currentLoseStreak || 0;
    state.currentWinStreak = data.currentWinStreak || 0;
    state.maxLoseStreak = data.maxLoseStreak || 0;
    state.totalGames = data.totalGames || 0;
    state.totalWins = data.totalWins || 0;
    state.recentMatches = data.recentMatches || [];
    state.patternCount = data.patternCount || 0;
    state.isRedMode = data.isRedMode || false;
    state.cooldownEndTime = data.cooldownEndTime || null;
  } catch (e) {
    // データ破損時はデフォルト状態を維持
    console.warn('localStorage データ復元に失敗:', e);
  }
}

// ========================================
// UI更新
// ========================================

/** 全表示項目を更新 */
function updateDisplay() {
  // 連敗数（大表示）
  els.loseStreakValue.textContent = state.currentLoseStreak;

  // 各ステータス
  els.winStreakValue.textContent = state.currentWinStreak;
  els.maxLoseStreakValue.textContent = state.maxLoseStreak;
  els.totalGamesValue.textContent = state.totalGames;

  // 勝率（小数点切り捨て整数）
  const winRate = state.totalGames > 0
    ? Math.floor((state.totalWins / state.totalGames) * 100)
    : 0;
  els.winRateValue.textContent = winRate + '%';
}

/** パルスアニメーションを発火 */
function triggerPulse() {
  els.loseStreakValue.classList.remove('pulse');
  // リフローを強制して再アニメーション可能にする
  void els.loseStreakValue.offsetWidth;
  els.loseStreakValue.classList.add('pulse');
}

/** 赤画面モードのUI切替 */
function applyRedMode(isRed) {
  if (isRed) {
    document.body.classList.add('red-mode');
    els.matchButtons.classList.add('hidden');
    els.redModeArea.classList.remove('hidden');
    els.resetArea.classList.add('hidden');
  } else {
    document.body.classList.remove('red-mode');
    els.matchButtons.classList.remove('hidden');
    els.redModeArea.classList.add('hidden');
    els.resetArea.classList.remove('hidden');
  }
}

/** クールダウン表示のUI切替 */
function applyCooldownUI(isCooldown) {
  if (isCooldown) {
    els.redModeArea.classList.add('hidden');
    els.cooldownArea.classList.remove('hidden');
    els.matchButtons.classList.add('hidden');
    els.resetArea.classList.add('hidden');
  } else {
    els.cooldownArea.classList.add('hidden');
  }
}

// ========================================
// 1勝2敗パターン判定
// ========================================

/**
 * 直近の試合履歴から1勝2敗パターンを判定する。
 *
 * ルール:
 *   - 直近履歴を最大9件保持
 *   - 3試合ごとに区切って判定（最新から3件、次の3件...）
 *   - 直近3試合が1勝2敗ならpatternCount++
 *   - そうでなければpatternCount=0（連続が途切れる）
 *   - patternCount >= 3 で赤画面発動
 */
function checkPattern() {
  const matches = state.recentMatches;
  const len = matches.length;

  // 3試合未満なら判定不要
  if (len < 3) return;

  // 総試合数が3の倍数の時だけ判定を行う
  if (state.totalGames % 3 !== 0) return;

  // 直近3試合を取得して判定
  const lastThree = matches.slice(-3);
  const wins = lastThree.filter(m => m === 'W').length;
  const losses = lastThree.filter(m => m === 'L').length;

  if (wins === 1 && losses === 2) {
    state.patternCount++;
  } else {
    state.patternCount = 0;
  }
}

// ========================================
// 赤画面判定
// ========================================

/** 赤画面発動条件チェック */
function checkRedCondition() {
  // 条件A: 3連敗
  if (state.currentLoseStreak >= 3) {
    return true;
  }

  // 条件B: 1勝2敗パターンが3回連続
  if (state.patternCount >= 3) {
    return true;
  }

  return false;
}

/** 赤画面モードに遷移 */
function enterRedMode() {
  state.isRedMode = true;
  applyRedMode(true);
  saveState();
}

// ========================================
// クールダウンタイマー
// ========================================

/** タイマーを開始 (5分 = 300秒) */
function startCooldown() {
  const duration = 5 * 60 * 1000; // 5分 (ms)
  state.cooldownEndTime = Date.now() + duration;
  saveState();

  applyCooldownUI(true);
  startCooldownTick();
}

/** タイマーの1秒ごとの更新処理 */
function startCooldownTick() {
  // 既存のインターバルをクリア
  if (cooldownInterval) {
    clearInterval(cooldownInterval);
  }

  updateCooldownDisplay();

  cooldownInterval = setInterval(() => {
    const remaining = state.cooldownEndTime - Date.now();

    if (remaining <= 0) {
      // タイマー終了
      clearInterval(cooldownInterval);
      cooldownInterval = null;
      endCooldown();
    } else {
      updateCooldownDisplay();
    }
  }, 1000);
}

/** クールダウン表示を更新 */
function updateCooldownDisplay() {
  const remaining = Math.max(0, state.cooldownEndTime - Date.now());
  const totalSec = Math.ceil(remaining / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;

  els.cooldownTimer.textContent =
    String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

/** クールダウン終了処理 */
function endCooldown() {
  state.isRedMode = false;
  state.cooldownEndTime = null;
  state.patternCount = 0;
  // 連敗数は維持（仕様通り）

  applyRedMode(false);
  applyCooldownUI(false);
  updateDisplay();
  saveState();
}

// ========================================
// 試合入力
// ========================================

/** 勝ち入力 */
function recordWin() {
  state.currentWinStreak++;
  state.currentLoseStreak = 0;
  state.totalGames++;
  state.totalWins++;

  // 履歴を追加（最大9件）
  state.recentMatches.push('W');
  if (state.recentMatches.length > 9) {
    state.recentMatches.shift();
  }

  // パターン判定
  checkPattern();

  updateDisplay();
  saveState();

  // 赤画面チェック（勝ちの場合は基本的に発動しないが念のため）
  if (checkRedCondition()) {
    enterRedMode();
  }
}

/** 負け入力 */
function recordLoss() {
  state.currentLoseStreak++;
  state.currentWinStreak = 0;
  state.totalGames++;

  // 最大連敗更新
  if (state.currentLoseStreak > state.maxLoseStreak) {
    state.maxLoseStreak = state.currentLoseStreak;
  }

  // 履歴を追加（最大9件）
  state.recentMatches.push('L');
  if (state.recentMatches.length > 9) {
    state.recentMatches.shift();
  }

  // パターン判定
  checkPattern();

  // パルスアニメーション
  triggerPulse();

  updateDisplay();
  saveState();

  // 赤画面チェック
  if (checkRedCondition()) {
    enterRedMode();
  }
}

// ========================================
// リセット
// ========================================

/** 全データリセット */
function resetAll() {
  if (!confirm('全てのデータをリセットしますか？')) return;

  state.currentLoseStreak = 0;
  state.currentWinStreak = 0;
  state.maxLoseStreak = 0;
  state.totalGames = 0;
  state.totalWins = 0;
  state.recentMatches = [];
  state.patternCount = 0;
  state.isRedMode = false;
  state.cooldownEndTime = null;

  if (cooldownInterval) {
    clearInterval(cooldownInterval);
    cooldownInterval = null;
  }

  applyRedMode(false);
  applyCooldownUI(false);
  updateDisplay();
  saveState();
}

// ========================================
// イベントリスナー
// ========================================

els.btnWin.addEventListener('click', recordWin);
els.btnLose.addEventListener('click', recordLoss);
els.btnQuit.addEventListener('click', startCooldown);
els.btnReset.addEventListener('click', resetAll);

// ========================================
// 初期化
// ========================================

function init() {
  // 状態を復元
  loadState();

  // 表示を更新
  updateDisplay();

  // クールダウン中だった場合の復元
  if (state.cooldownEndTime) {
    const remaining = state.cooldownEndTime - Date.now();

    if (remaining > 0) {
      // まだクールダウン中 → タイマー再開
      document.body.classList.add('red-mode');
      applyCooldownUI(true);
      startCooldownTick();
    } else {
      // タイマーは既に終了 → 通常モードに復帰
      endCooldown();
    }
  } else if (state.isRedMode) {
    // 赤画面モードを復元（クールダウン未開始）
    applyRedMode(true);
  }
}

// アプリ起動
init();
