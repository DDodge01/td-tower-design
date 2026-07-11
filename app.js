// Game Spec Data
const baseStats = {
  atk: 15,
  spd: 1.2,
  rng: 150
};

const coreEffects = {
  atk: { value: 10, label: '+10', name: '⚔️ ATK 코어' },
  spd: { value: 0.3, label: '+0.3', name: '⚡ SPD 코어' },
  rng: { value: 40, label: '+40', name: '🎯 RNG 코어' }
};

// Simulation State
let state = {
  slots: [null, null, null],
  energy: 3,
  killCount: 0,
  installedTowers: 0,
  extraPen: 0,       // Added input pen
  
  // Monster stats
  monsterDef: 5,
  monsterDist: 200,
  monsterHp: 50,
  monsterMaxHp: 50,
  
  isAutoAttacking: false
};

let activeSlotIndex = null;
let autoAttackTimer = null;

// DOM Elements
const docTabs = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

const coreSlots = document.querySelectorAll('.core-slot');
const coreModal = document.getElementById('core-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const coreOptButtons = document.querySelectorAll('.core-opt-btn');

// Stats Elements
const statAtkVal = document.querySelector('#stat-atk .stat-value');
const statAtkBar = document.querySelector('#stat-atk .progress-bar');
const statSpdVal = document.querySelector('#stat-spd .stat-value');
const statSpdBar = document.querySelector('#stat-spd .progress-bar');
const statRngVal = document.querySelector('#stat-rng .stat-value');
const statRngBar = document.querySelector('#stat-rng .progress-bar');
const statPenVal = document.getElementById('pen-display-val');
const statPenBar = document.querySelector('#stat-pen .progress-bar');

const inputPen = document.getElementById('input-pen');

// Combat Elements
const monsterDefSlider = document.getElementById('monster-def-slider');
const monsterDefValText = document.getElementById('monster-def-val');
const monsterDistSlider = document.getElementById('monster-dist-slider');
const monsterDistValText = document.getElementById('monster-dist-val');

const monsterBox = document.getElementById('monster-box');
const monsterDistStatus = document.getElementById('monster-dist-status');
const monsterHpBar = document.getElementById('monster-hp-bar');
const monsterHpText = document.getElementById('monster-hp-text');

const btnFire = document.getElementById('btn-fire');
const btnAutoAttack = document.getElementById('btn-auto-attack');

const calcAtk = document.getElementById('calc-atk');
const calcDef = document.getElementById('calc-def');
const calcPen = document.getElementById('calc-pen');
const calcResult = document.getElementById('calc-result');

// Energy Elements
const energyCountText = document.getElementById('energy-count');
const killCountText = document.getElementById('kill-count-text');
const killProgress = document.getElementById('kill-progress');
const btnKillMonster = document.getElementById('btn-kill-monster');
const btnBuildTower = document.getElementById('btn-build-tower');
const simLog = document.getElementById('sim-log');

const rangeRing = document.getElementById('range-ring');

// --- Tab System ---
docTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    docTabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));

    tab.classList.add('active');
    const tabId = tab.dataset.tab;
    document.getElementById(tabId).classList.add('active');

    if (tabId === 'tab-core' || tabId === 'tab-combat') {
      try {
        mermaid.contentLoaded();
      } catch (e) {
        console.log("Mermaid load deferred");
      }
    }
  });
});

// --- Modal System ---
coreSlots.forEach(slot => {
  slot.addEventListener('click', () => {
    activeSlotIndex = parseInt(slot.dataset.slotId);
    openModal();
  });
});

modalCloseBtn.addEventListener('click', closeModal);
window.addEventListener('click', (e) => {
  if (e.target === coreModal) closeModal();
});

function openModal() {
  coreModal.classList.add('active');
}

function closeModal() {
  coreModal.classList.remove('active');
  activeSlotIndex = null;
}

// Select core option
coreOptButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const coreType = btn.dataset.coreType;
    if (activeSlotIndex !== null) {
      equipCore(activeSlotIndex, coreType === 'none' ? null : coreType);
      closeModal();
    }
  });
});

// --- Input Controls ---
inputPen.addEventListener('input', (e) => {
  let val = parseInt(e.target.value);
  if (isNaN(val) || val < 0) val = 0;
  state.extraPen = val;
  updateStats();
});

monsterDefSlider.addEventListener('input', (e) => {
  const val = parseInt(e.target.value);
  state.monsterDef = val;
  monsterDefValText.innerText = val;
  updateFormulaDisplay();
});

monsterDistSlider.addEventListener('input', (e) => {
  const val = parseInt(e.target.value);
  state.monsterDist = val;
  monsterDistValText.innerText = val + 'px';
  checkTargetRange();
});

// --- Game Logic Functions ---

// Add log entry
function addLog(message, type = 'system') {
  const time = new Date().toLocaleTimeString('ko-KR', { hour12: false });
  const logItem = document.createElement('div');
  logItem.className = `log-item ${type}`;
  logItem.innerText = `[${time}] ${message}`;
  simLog.appendChild(logItem);
  simLog.scrollTop = simLog.scrollHeight;
}

// Equip core to slot
function equipCore(slotIndex, type) {
  state.slots[slotIndex] = type;
  
  const slotEl = document.querySelector(`.core-slot[data-slot-id="${slotIndex}"]`);
  const slotInner = slotEl.querySelector('.slot-inner');

  if (type) {
    slotEl.classList.add('active');
    slotEl.setAttribute('data-type', type);
    
    let emoji = '⚔️';
    if (type === 'spd') emoji = '⚡';
    if (type === 'rng') emoji = '🎯';

    slotInner.innerHTML = `
      <div class="plus-icon">${emoji}</div>
      <span class="slot-label">${coreEffects[type].name.split(' ')[1]}</span>
    `;
    
    addLog(`슬롯 0${slotIndex + 1}에 ${coreEffects[type].name}를 장착했습니다.`, 'info');
  } else {
    slotEl.classList.remove('active');
    slotEl.removeAttribute('data-type');
    slotInner.innerHTML = `
      <div class="plus-icon">+</div>
      <span class="slot-label">SLOT 0${slotIndex + 1}</span>
    `;
    addLog(`슬롯 0${slotIndex + 1}의 코어를 해제했습니다.`, 'system');
  }

  updateStats();
  
  // Re-adjust auto attack speed if running
  if (state.isAutoAttacking) {
    toggleAutoAttack(true); // Restart with new speed
  }
}

// Get Current Tower Stats
function getCurrentStats() {
  let extraAtk = 0;
  let extraSpd = 0;
  let extraRng = 0;

  state.slots.forEach(slotType => {
    if (slotType === 'atk') extraAtk += coreEffects.atk.value;
    if (slotType === 'spd') extraSpd += coreEffects.spd.value;
    if (slotType === 'rng') extraRng += coreEffects.rng.value;
  });

  return {
    atk: baseStats.atk + extraAtk,
    spd: baseStats.spd + extraSpd,
    rng: baseStats.rng + extraRng,
    pen: state.extraPen,
    extraAtk,
    extraSpd,
    extraRng
  };
}

// Calculate and update tower stats UI
function updateStats() {
  const current = getCurrentStats();

  // Render values
  statAtkVal.innerHTML = `${current.atk} ${current.extraAtk > 0 ? `<span class="bonus-val">(+${current.extraAtk})</span>` : ''}`;
  statSpdVal.innerHTML = `${current.spd.toFixed(1)} ${current.extraSpd > 0 ? `<span class="bonus-val">(+${current.extraSpd.toFixed(1)})</span>` : ''}`;
  statRngVal.innerHTML = `${current.rng} ${current.extraRng > 0 ? `<span class="bonus-val">(+${current.extraRng})</span>` : ''}`;
  statPenVal.innerHTML = `${current.pen}`;

  // Update Progress Bars (dynamic scale)
  statAtkBar.style.width = `${Math.min((current.atk / 60) * 100, 100)}%`;
  statSpdBar.style.width = `${Math.min((current.spd / 2.5) * 100, 100)}%`;
  statRngBar.style.width = `${Math.min((current.rng / 300) * 100, 100)}%`;
  statPenBar.style.width = `${Math.min((current.pen / 25) * 100, 100)}%`;

  // Draw Range ring scale (Visual Feedback)
  // Base visual box size is 240px, let's treat base range (150px) as radius, scale accordingly.
  // 150px range visual corresponds to width: 300px
  const diameter = current.rng * 2;
  rangeRing.style.width = `${diameter}px`;
  rangeRing.style.height = `${diameter}px`;

  updateFormulaDisplay();
  checkTargetRange();
}

// Update damage formula texts
function updateFormulaDisplay() {
  const current = getCurrentStats();
  calcAtk.innerText = current.atk;
  calcDef.innerText = state.monsterDef;
  calcPen.innerText = current.pen;
  
  const finalDamage = Math.max(0, current.atk - Math.max(0, state.monsterDef - current.pen));
  calcResult.innerText = finalDamage;
}

// Target in-range check
function checkTargetRange() {
  const current = getCurrentStats();
  if (state.monsterDist <= current.rng) {
    monsterBox.classList.add('in-range');
    monsterDistStatus.innerText = '사거리 내 (공격 가능)';
    monsterDistStatus.style.color = '#00f2fe';
  } else {
    monsterBox.classList.remove('in-range');
    monsterDistStatus.innerText = '사거리 밖 (사격 불가)';
    monsterDistStatus.style.color = '';
  }
}

// Single Fire Logic
function fireAttack() {
  const current = getCurrentStats();
  
  // Range check
  if (state.monsterDist > current.rng) {
    addLog('공격 실패: 대상이 사거리를 벗어났습니다.', 'warn');
    return;
  }
  
  // Death check
  if (state.monsterHp <= 0) {
    addLog('공격 불가: 이미 사망한 대상입니다.', 'warn');
    return;
  }

  // Damage logic
  const finalDamage = Math.max(0, current.atk - Math.max(0, state.monsterDef - current.pen));
  state.monsterHp = Math.max(0, state.monsterHp - finalDamage);

  // HP Bar UI Update
  monsterHpBar.style.width = `${(state.monsterHp / state.monsterMaxHp) * 100}%`;
  monsterHpText.innerText = `${state.monsterHp} / ${state.monsterMaxHp}`;

  // Hit Animation
  monsterBox.classList.add('attacked');
  setTimeout(() => {
    monsterBox.classList.remove('attacked');
  }, 150);

  addLog(`💥 타워 공격! 피해량 ${finalDamage}을 입혔습니다. (적 HP: ${state.monsterHp})`, 'info');

  // Kill processing
  if (state.monsterHp <= 0) {
    processMonsterKill();
  }
}

// Kill processor
function processMonsterKill() {
  monsterBox.classList.add('dead');
  monsterDistStatus.innerText = '사망 (처치됨)';
  monsterDistStatus.style.color = '#ff4a5a';
  
  state.killCount++;
  addLog('👾 적 몬스터를 처치했습니다!', 'success');

  // Energy distribution
  if (state.killCount >= 5) {
    state.killCount = 0;
    state.energy++;
    triggerEnergyGlow();
    addLog('🔋 몬스터 5마리 처치 달성! 에너지를 1 획득했습니다.', 'success');
  }

  killCountText.innerText = `${state.killCount} / 5 마리`;
  killProgress.style.width = `${(state.killCount / 5) * 100}%`;
  energyCountText.innerText = state.energy;

  // Auto Respawn delay
  setTimeout(() => {
    respawnMonster();
  }, 1200);
}

// Respawn monster
function respawnMonster() {
  state.monsterHp = state.monsterMaxHp;
  monsterHpBar.style.width = '100%';
  monsterHpText.innerText = `${state.monsterHp} / ${state.monsterMaxHp}`;
  monsterBox.classList.remove('dead');
  
  checkTargetRange();
  addLog('🆕 새로운 테스트용 몬스터가 출현했습니다.', 'system');
}

// Toggle Auto Attack Loop
function toggleAutoAttack(forceStart = false) {
  if (state.isAutoAttacking && !forceStart) {
    // Stop
    state.isAutoAttacking = false;
    btnAutoAttack.classList.remove('btn-primary');
    btnAutoAttack.classList.add('btn-secondary');
    btnAutoAttack.innerText = '🔄 자동 공격 토글 : OFF';
    clearInterval(autoAttackTimer);
    autoAttackTimer = null;
    addLog('자동 공격이 비활성화되었습니다.', 'system');
  } else {
    // Start or Speed update
    if (autoAttackTimer) clearInterval(autoAttackTimer);
    
    state.isAutoAttacking = true;
    btnAutoAttack.classList.remove('btn-secondary');
    btnAutoAttack.classList.add('btn-primary');
    btnAutoAttack.innerText = '🔄 자동 공격 토글 : ON';
    
    const current = getCurrentStats();
    // Attack Interval = 1000 / Attack Speed
    const intervalMs = 1000 / current.spd;
    
    autoAttackTimer = setInterval(() => {
      if (state.monsterHp > 0) {
        fireAttack();
      }
    }, intervalMs);
    
    if (!forceStart) {
      addLog(`자동 공격이 활성화되었습니다. (공격 주기: 약 ${(intervalMs/1000).toFixed(2)}초)`, 'system');
    }
  }
}

// Event Bindings
btnFire.addEventListener('click', fireAttack);
btnAutoAttack.addEventListener('click', () => toggleAutoAttack());

// Kill Monster manually
btnKillMonster.addEventListener('click', () => {
  if (state.monsterHp > 0) {
    state.monsterHp = 0;
    monsterHpBar.style.width = '0%';
    monsterHpText.innerText = `0 / ${state.monsterMaxHp}`;
    processMonsterKill();
  } else {
    addLog('이미 사망 상태이므로 수동 처치할 수 없습니다.', 'warn');
  }
});

// Build Tower action
btnBuildTower.addEventListener('click', () => {
  if (state.energy >= 1) {
    state.energy--;
    state.installedTowers++;
    energyCountText.innerText = state.energy;
    addLog(`🗼 타워를 건설했습니다! (누적 타워 수: ${state.installedTowers}개)`, 'success');
    
    const img = document.getElementById('tower-img');
    img.style.transform = 'scale(0.8)';
    setTimeout(() => {
      img.style.transform = '';
    }, 200);
  } else {
    triggerEnergyWarning();
    addLog('에너지가 부족하여 타워를 설치할 수 없습니다! (에너지 1 필요)', 'warn');
  }
});

// Visual Effects
function triggerEnergyGlow() {
  const display = document.querySelector('.energy-display');
  display.style.boxShadow = '0 0 20px rgba(57, 255, 20, 0.8)';
  display.style.transform = 'scale(1.1)';
  setTimeout(() => {
    display.style.boxShadow = '';
    display.style.transform = '';
  }, 300);
}

function triggerEnergyWarning() {
  const display = document.querySelector('.energy-display');
  display.style.borderColor = '#ff4a5a';
  display.style.boxShadow = '0 0 20px rgba(255, 74, 90, 0.8)';
  display.style.transform = 'scale(0.95)';
  
  let shakeInterval = setInterval(() => {
    display.style.transform = `translateX(${Math.sin(Date.now()) * 4}px)`;
  }, 50);

  setTimeout(() => {
    clearInterval(shakeInterval);
    display.style.borderColor = '';
    display.style.boxShadow = '';
    display.style.transform = '';
  }, 400);
}

// Initial Setup
updateStats();
