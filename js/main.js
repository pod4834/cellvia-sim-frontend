// ============================================================================
// [00] 환경 감지 및 API 기본 경로 설정 (로컬 개발 3005 포트 강제 고정)
// ============================================================================
(function ensureMainJsApiBase() {
    const host = window.location.hostname;
    const isLocal = (host === '127.0.0.1' || host === 'localhost' || host === '' || window.location.protocol === 'file:');
    window.IS_LOCAL_DEV = isLocal;
    const resolvedBase = isLocal ? 'http://127.0.0.1:3005' : window.location.origin;
    window.API_BASE = resolvedBase.replace(/\/+$/, '');
    window.API_BASE_URL = window.API_BASE;
})();

// ============================================================================
// [01] 전역 상태 변수 초기화 및 계보도 정중앙 정렬
// ============================================================================
window.currentSelectedId = window.currentSelectedId || null;
window.recommenderRootId = window.recommenderRootId || null;
window.currentPeriodAnchorDate = window.currentPeriodAnchorDate || new Date();
window.salesSortOrder = window.salesSortOrder || 'desc';
window.cardClickTimer = null;
window.addPartnerState = window.addPartnerState || { recommenderId: null, sponsorId: null, position: 'left', isAddingParent: false };
window.integrated_sales_history = window.integrated_sales_history || [];
window.perfCache = {};
window.treeData = null;
window.sidebarForceHiddenBySettings = false;

window.cardSettings = window.cardSettings || {
    id: true, name: true, rank: true, type: true, code: true, joinDate: true,
    recName: true, recId: true, firstSales: false, lastSales: false
};

// [01-1] 계보도 초기 위치 정중앙 정렬
window.centerRootNode = function() {
    const wrapper = document.getElementById('tree-wrapper') || document.querySelector('.tree-wrapper');
    const container = document.getElementById('canvas-container') || (wrapper ? wrapper.parentElement : null);
    if (!wrapper || !container) return;

    window.scale = 0.85;
    const rootCard = document.querySelector('.node-card');

    if (!rootCard) {
        setTimeout(window.centerRootNode, 100);
        return;
    }

    let offsetLeftSum = 0;
    let offsetTopSum = 0;
    let curr = rootCard;
    while (curr && curr !== wrapper) {
        offsetLeftSum += curr.offsetLeft;
        offsetTopSum += curr.offsetTop;
        curr = curr.offsetParent;
    }
    const cardCenterX = offsetLeftSum + (rootCard.offsetWidth / 2);
    const rootTopY = offsetTopSum;

    const containerWidth = container.clientWidth || window.innerWidth;
    window.panX = (containerWidth / 2) - (cardCenterX * window.scale);
    window.panY = 40 - (rootTopY * window.scale);

    wrapper.style.setProperty('transform-origin', '0 0', 'important');
    wrapper.style.setProperty('transform', `translate(${window.panX}px, ${window.panY}px) scale(${window.scale})`, 'important');
};

// ============================================================================
// [02] 좌측 패널 DOM 탐색 헬퍼 (매출/구독 내역)
// ============================================================================
window.getSmartLeftPanel = function() {
    const salesW = document.getElementById('salesWidget');
    if (salesW) return salesW;

    let explicit = document.querySelector('aside, .left-panel, #left-sidebar, .sidebar, .panel-left');
    if (explicit && explicit.innerText.includes('매출')) return explicit;

    let textNode = Array.from(document.querySelectorAll('*')).find(n =>
        n.childNodes.length === 1 && n.innerText && (n.innerText.includes('MMDD (4자리)') || n.innerText.includes('매출 및 구독 내역'))
    );

    if (textNode) {
        let curr = textNode;
        let topWrapper = curr;
        while (curr && curr.tagName !== 'BODY' && curr.tagName !== 'MAIN') {
            if (curr.clientWidth >= 200 && curr.clientHeight >= 300) {
                topWrapper = curr;
            }
            curr = curr.parentElement;
        }
        return topWrapper;
    }

    return document.querySelector('aside');
};

// ============================================================================
// [03] 하단 실적/수당 위젯 슬라이드 접기·펼치기 기본 호환 함수
// ============================================================================
window.toggleFoldPerfWidget = function() {
    if (typeof window.setPerfSidebarState === 'function') {
        const perfW = document.getElementById('perfWidget');
        if (perfW) {
            const isClosed = perfW.classList.contains('closed') || perfW.getAttribute('data-minimized') === 'true' || perfW.getBoundingClientRect().height <= 55;
            window.setPerfSidebarState(!isClosed);
            return;
        }
    }
};

// ============================================================================
// [04] 상단 헤더 톱니바퀴 (표시 설정) 토글 및 카드 표시 항목 제어 기능
// ============================================================================
window.toggleSettingsMenu = function(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const menu = document.getElementById('settingsDropdown') || document.getElementById('settingsMenu') || document.querySelector('.settings-menu');
    if (menu) {
        const isHidden = window.getComputedStyle(menu).display === 'none' || menu.style.display === 'none';
        if (isHidden) {
            menu.style.setProperty('display', 'block', 'important');
        } else {
            menu.style.setProperty('display', 'none', 'important');
        }
    }
};

window.updateSetting = function(arg1, arg2) {
    window.cardSettings = window.cardSettings || {
        id: true, name: true, rank: true, type: true, code: true, joinDate: true,
        recName: true, recId: true, firstSales: false, lastSales: false
    };

    let settingKey = null;
    let isChecked = undefined;

    if (typeof arg1 === 'string') {
        settingKey = arg1;
        if (typeof arg2 === 'boolean') {
            isChecked = arg2;
        } else if (arg2 && arg2.type === 'checkbox') {
            isChecked = arg2.checked;
        } else if (window.event && window.event.target && window.event.target.type === 'checkbox') {
            isChecked = window.event.target.checked;
        }
    } else if (arg1 && arg1.type === 'checkbox') {
        isChecked = arg1.checked;
        settingKey = typeof arg2 === 'string' ? arg2 : (arg1.dataset.key || arg1.id);
    }

    const keyMap = {
        'id': 'id', 'member_id': 'id', 'chk-id': 'id', '회원id': 'id',
        'name': 'name', 'chk-name': 'name', '회원이름': 'name',
        'rank': 'rank', 'chk-rank': 'rank', '직급': 'rank',
        'type': 'type', 'chk-type': 'type', '회원구분': 'type',
        'code': 'code', 'chk-code': 'code', '회원코드': 'code',
        'joindate': 'joinDate', 'join_date': 'joinDate', 'chk-joindate': 'joinDate', '가입일': 'joinDate',
        'recname': 'recName', 'rec_name': 'recName', 'chk-recname': 'recName', '추천인명': 'recName',
        'recid': 'recId', 'rec_id': 'recId', 'chk-recid': 'recId', '추천인id': 'recId',
        'firstsales': 'firstSales', 'first_sales': 'firstSales', 'chk-firstsales': 'firstSales', '최초매출일': 'firstSales',
        'lastsales': 'lastSales', 'last_sales': 'lastSales', 'chk-lastsales': 'lastSales', '최종매출일': 'lastSales'
    };

    let normKey = settingKey ? (keyMap[String(settingKey).trim().toLowerCase()] || settingKey) : null;

    if ((!normKey || !(normKey in window.cardSettings)) && window.event && window.event.target) {
        const lbl = window.event.target.closest('label');
        if (lbl) {
            const txt = lbl.innerText.replace(/\s+/g, '').toLowerCase();
            if (keyMap[txt]) normKey = keyMap[txt];
        }
    }

    if (normKey && (normKey in window.cardSettings)) {
        window.cardSettings[normKey] = (typeof isChecked === 'boolean') ? isChecked : !window.cardSettings[normKey];
    }

    if (typeof window.reRenderTreeKeepViewport === 'function') {
        window.reRenderTreeKeepViewport();
    } else if (typeof window.renderTree === 'function') {
        window.renderTree(false);
    }
};

window.updateCardSetting = window.updateSetting;
window.toggleCardSetting = window.updateSetting;

(() => {
    'use strict';

    // 중복 초기화 방지
    if (window.__BS_WIDGET_CONTROLLER__) return;

    function isSalesFilterWidget(widgetId) {
        if (!widgetId) return false;
        const lower = String(widgetId).toLowerCase();
        return lower.includes('filter') || lower.includes('sales-search');
    }

    function getWidgetElement(widgetId) {
        if (!widgetId) return null;
        return document.getElementById(widgetId) || document.querySelector(`[data-widget-id="${CSS.escape(String(widgetId))}"]`);
    }

    function applyDomOpenState(el, shouldOpen, displayValue = 'block') {
        if (!el) return;
        el.dataset.open = shouldOpen ? 'true' : 'false';
        el.classList.toggle('is-open', shouldOpen);
        el.classList.toggle('open', shouldOpen);
        el.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
        el.style.display = shouldOpen ? displayValue : 'none';
    }

    function isWidgetOpen(widgetId) {
        const el = getWidgetElement(widgetId);
        if (!el) return false;
        if (el.dataset.open === 'true') return true;
        if (el.dataset.open === 'false') return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
    }

    /**
     * 위젯 열기 (중복 호출 시 상태만 동기화)
     */
    function openWidget(widgetId, options = {}) {
        if (!widgetId) return false;

        if (isSalesFilterWidget(widgetId) && typeof window.toggleSalesSearchPopup === 'function') {
            window.toggleSalesSearchPopup(true);
        }

        const el = getWidgetElement(widgetId);
        if (el) {
            applyDomOpenState(el, true, options.display || el.dataset.openDisplay || 'block');
        }
        return true;
    }

    /**
     * 위젯 닫기 (toggle을 부르지 않고 직접 닫기만 수행)
     */
    function closeWidget(widgetId) {
        if (!widgetId) return false;

        if (isSalesFilterWidget(widgetId) && typeof window.toggleSalesSearchPopup === 'function') {
            window.toggleSalesSearchPopup(false);
        }

        const el = getWidgetElement(widgetId);
        if (el) {
            applyDomOpenState(el, false);
        }
        return true;
    }

    /**
     * 위젯 토글 (forceState가 boolean이면 그 상태로 고정, 없으면 현재 상태 반전)
     */
    function toggleWidget(widgetId, forceState, options = {}) {
        if (!widgetId) return false;
        const nextOpen = typeof forceState === 'boolean' ? forceState : !isWidgetOpen(widgetId);
        return nextOpen ? openWidget(widgetId, options) : closeWidget(widgetId);
    }

    // 기존 전역 함수명 유지 (재정의 대신 위임)
    window.openWidgetGlobal = openWidget;
    window.closeWidgetGlobal = closeWidget;
    window.toggleWidgetGlobal = toggleWidget;
    window.isWidgetOpenGlobal = isWidgetOpen;

    window.__BS_WIDGET_CONTROLLER__ = {
        open: openWidget,
        close: closeWidget,
        toggle: toggleWidget,
        isOpen: isWidgetOpen
    };
})();

// ============================================================================
// [06] 입력 포맷 유틸리티 (MMDD -> YYYY-MM-DD 변환, VK/VJ 자동부여, 매출일 자동 검색)
// ============================================================================
window.getTodayString = function() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

window.formatDateMMDD = function(inputEl, syncSalesDates = false) {
    if (!inputEl || !inputEl.value) return;
    let val = String(inputEl.value).replace(/[^0-9]/g, '');
    let targetYear = window.currentPeriodYear || new Date().getFullYear();

    if (val.length === 4) {
        inputEl.value = `${targetYear}-${val.substring(0, 2)}-${val.substring(2, 4)}`;
    } else if (val.length >= 8) {
        inputEl.value = `${val.substring(0, 4)}-${val.substring(4, 6)}-${val.substring(6, 8)}`;
    }

    if (syncSalesDates || inputEl.id === 'm-join-date') {
        const firstEl = document.getElementById('m-first-date');
        const lastEl = document.getElementById('m-last-date');
        if (firstEl) firstEl.value = inputEl.value;
        if (lastEl) lastEl.value = inputEl.value;
    }
};

window.formatVKId = function(inputEl) {
    if (!inputEl) return;
    const isVj = (window.currentCanvasMode === 'vj');
    let raw = String(inputEl.value || '').trim().toUpperCase();
    let val = raw.replace(/[^0-9]/g, '');

    if (val) {
        inputEl.value = isVj ? `VJ-${val.padStart(3, '0')}` : `VK-${val}`;
    } else {
        inputEl.value = '';
    }

    if (inputEl.id === 'm-rec-id') {
        let nameEl = document.getElementById('m-rec-name');
        if (nameEl) {
            if (!val) {
                nameEl.value = '';
                nameEl.placeholder = '자동검색 또는 직접입력';
            } else {
                let node = window.findMemberNode(inputEl.value);
                if (node && node.name) {
                    nameEl.value = node.name;
                    nameEl.dataset.autoFilled = 'true';
                } else {
                    if (nameEl.dataset.autoFilled === 'true') {
                        nameEl.value = '';
                    }
                    nameEl.dataset.autoFilled = 'false';
                    nameEl.placeholder = '미등록 (직접 입력 가능)';
                }
            }
        }
        if (typeof window.updateModalCodeByPos === 'function') window.updateModalCodeByPos();
    }
};

window.cleanDateStr = function(str) {
    if (!str) return '';
    let s = String(str).trim();
    if (s.includes('T')) s = s.split('T')[0];
    if (s.includes(' ')) s = s.split(' ')[0];
    if (s.includes('.')) s = s.replace(/\./g, '-');
    let numOnly = s.replace(/[^0-9]/g, '');
    let targetYear = window.currentPeriodYear || new Date().getFullYear();
    if (numOnly.length === 4) return `${targetYear}-${numOnly.slice(0, 2)}-${numOnly.slice(2, 4)}`;
    if (numOnly.length >= 8) return `${numOnly.slice(0, 4)}-${numOnly.slice(4, 6)}-${numOnly.slice(6, 8)}`;
    return s.slice(0, 10);
};

window.getSalesDatesFromHistory = function(memberId, fallbackJoinDate = '') {
    if (!memberId) return { first: fallbackJoinDate, last: fallbackJoinDate, hasHistory: false };
    const normTarget = String(memberId).trim().toLowerCase().replace(/^v[kj]-?/, '');

    const salesList = [];
    if (Array.isArray(window.integrated_sales_history)) {
        salesList.push(...window.integrated_sales_history);
    }
    if (typeof window.getAllSalesListFromDB === 'function') {
        salesList.push(...window.getAllSalesListFromDB());
    }

    let minDate = '';
    let maxDate = '';

    salesList.forEach(item => {
        if (!item) return;
        const itemMid = String(item.member_id || item.memberId || item.id || '').trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (itemMid !== normTarget) return;

        const rawD = item.transaction_date || item.sales_date || item.buy_date || item.date || item.created_at || '';
        const dStr = window.cleanDateStr(rawD);
        if (!dStr || !/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;

        if (!minDate || dStr < minDate) minDate = dStr;
        if (!maxDate || dStr > maxDate) maxDate = dStr;
    });

    if ((!minDate || !maxDate) && window.memberSalesDateMap && window.memberSalesDateMap[normTarget]) {
        if (!minDate) minDate = window.memberSalesDateMap[normTarget].first || '';
        if (!maxDate) maxDate = window.memberSalesDateMap[normTarget].last || '';
    }

    if (minDate || maxDate) {
        return {
            first: minDate || maxDate,
            last: maxDate || minDate,
            hasHistory: true
        };
    }

    const node = typeof window.findMemberNode === 'function' ? window.findMemberNode(memberId) : null;
    const nodeFirst = node ? window.cleanDateStr(node.firstSales || node.firstSalesDate || node.first_sales || node.first_sales_date || '') : '';
    const nodeLast = node ? window.cleanDateStr(node.lastSales || node.lastSalesDate || node.last_sales || node.last_sales_date || '') : '';
    const cleanJoin = window.cleanDateStr(fallbackJoinDate || (node ? (node.joinDate || node.join_date || node.regDate || '') : ''));

    return {
        first: nodeFirst || cleanJoin || '',
        last: nodeLast || cleanJoin || '',
        hasHistory: false
    };
};

window.fetchMemberSalesDatesFromAPI = async function(memberId) {
    if (!window.API_BASE || !memberId) return null;
    try {
        const res = await fetch(`${window.API_BASE}/api/sales/${encodeURIComponent(memberId)}`);
        if (!res.ok) return null;
        const data = await res.json();
        const rows = Array.isArray(data) ? data : (data.sales || data.history || data.data || []);
        if (rows.length > 0) {
            window.integrated_sales_history = window.integrated_sales_history || [];
            rows.forEach(r => {
                window.integrated_sales_history.push({ ...r, member_id: r.member_id || memberId });
            });
            return window.getSalesDatesFromHistory(memberId);
        }
    } catch (e) {}
    return null;
};

// ============================================================================
// [07] 신규 파트너 추가 모달창 및 플로팅 위젯 레이어/기간검색 필터 제어
// ============================================================================
window.initPartnerModal = function() {
    if (!document.getElementById('addPartnerModal')) {
        const modalHTML = `
            <div id="addPartnerModal" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 2147483645 !important; align-items: center; justify-content: center;">
                <div style="background: #1f2937; padding: 25px; border-radius: 10px; border: 1px solid #374151; color: white; width: 500px; max-height: 90vh; overflow-y: auto; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
                    <h3 style="margin-top: 0; color: #60a5fa; border-bottom: 1px solid #374151; padding-bottom: 10px; font-size: 18px;">신규 파트너 추가</h3>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">회원 ID (숫자만 입력)</label><input type="text" id="m-member-id" placeholder="VK- 자동입력" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" oninput="window.formatVKId(this)" onblur="if(typeof window.syncNewPartnerSalesDatesById === 'function') window.syncNewPartnerSalesDatesById(this.value)"></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">회원이름 (Name)</label><input type="text" id="m-name" placeholder="이름 입력" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;"></div>
                        <div>
                            <label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">직급 (Rank)</label>
                            <select id="m-rank" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;">
                                <option value="GUEST" selected>GUEST</option>
                                <option value="MEMBER">MEMBER</option>
                                <option value="MANIA">MANIA</option>
                                <option value="MANAGER">MANAGER</option>
                                <option value="DIRECTOR">DIRECTOR</option>
                                <option value="EMERALD">EMERALD</option>
                                <option value="MASTER">MASTER</option>
                                <option value="CHIEF">CHIEF</option>
                            </select>
                        </div>
                        <div>
                            <label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">회원구분 (Type)</label>
                            <select id="m-type" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;">
                                <option value="사업자" selected>사업자</option>
                                <option value="소비자">소비자</option>
                                <option value="복제">복제</option>
                            </select>
                        </div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">후원인 ID (Parent ID)</label><input type="text" id="m-spon-id" style="width: 100%; box-sizing: border-box; padding: 8px; background: #374151; border: 1px solid #4b5563; color: #d1d5db; border-radius: 4px;" readonly></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">배치 라인 (Position)</label><select id="m-pos" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" onchange="if(typeof window.updateModalCodeByPos === 'function') window.updateModalCodeByPos()"><option value="left">A라인 (좌측)</option><option value="right">B라인 (우측)</option></select></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">추천인 ID (숫자만 입력)</label><input type="text" id="m-rec-id" placeholder="VK- 자동입력" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" oninput="window.formatVKId(this)"></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">추천인명 (자동검색 / 수동입력)</label><input type="text" id="m-rec-name" placeholder="자동검색 또는 직접입력" oninput="this.dataset.autoFilled='false'" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #60a5fa; border-radius: 4px; font-weight: bold;"></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">가입일 (MMDD 입력)</label><input type="text" id="m-join-date" placeholder="MMDD (예: 1013)" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" onblur="window.formatDateMMDD(this, true)" onkeydown="if(event.key==='Enter') this.blur();"></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">최초매출일 (MMDD / 자동입력)</label><input type="text" id="m-first-date" placeholder="YYYY-MM-DD (MMDD 가능)" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" onblur="window.formatDateMMDD(this)" onkeydown="if(event.key==='Enter') this.blur();"></div>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">최종매출일 (MMDD / 자동입력)</label><input type="text" id="m-last-date" placeholder="YYYY-MM-DD (MMDD 가능)" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;" onblur="window.formatDateMMDD(this)" onkeydown="if(event.key==='Enter') this.blur();"></div>
                        <div><label style="display: block; font-size: 12px; color: #9ca3af; margin-bottom: 4px;">부여될 회원코드 (Code)</label><input type="text" id="m-code" style="width: 100%; box-sizing: border-box; padding: 8px; background: #111827; border: 1px solid #4b5563; color: #10b981; font-weight: bold; border-radius: 4px;" readonly></div>
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 10px;">
                        <button onclick="document.getElementById('addPartnerModal').style.display='none'" style="padding: 8px 16px; background: #374151; color: white; border: none; border-radius: 4px; cursor: pointer;">취소</button>
                        <button onclick="window.submitAddPartner()" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: bold;">등록하기</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        const modal = document.getElementById('addPartnerModal');
        const observer = new MutationObserver(() => {
            if (modal.style.display === 'block') modal.style.display = 'flex';
        });
        observer.observe(modal, { attributes: true, attributeFilter: ['style'] });
    }
};

window.syncNewPartnerSalesDatesById = async function(memberId) {
    if (!memberId) return;
    const joinVal = document.getElementById('m-join-date')?.value.trim() || window.getTodayString();
    if (typeof window.getSalesDatesFromHistory === 'function') {
        let hist = window.getSalesDatesFromHistory(memberId, joinVal);
        if (!hist.hasHistory && typeof window.fetchMemberSalesDatesFromAPI === 'function') {
            const apiHist = await window.fetchMemberSalesDatesFromAPI(memberId);
            if (apiHist && apiHist.hasHistory) hist = apiHist;
        }
        const firstEl = document.getElementById('m-first-date');
        const lastEl = document.getElementById('m-last-date');
        if (hist && hist.hasHistory) {
            if (firstEl) firstEl.value = hist.first;
            if (lastEl) lastEl.value = hist.last;
        }
    }
};

window.submitAddPartner = async function() {
    const newId = document.getElementById('m-member-id')?.value.trim();
    const newName = document.getElementById('m-name')?.value.trim();
    const rank = document.getElementById('m-rank')?.value || 'GUEST';
    const type = document.getElementById('m-type')?.value || '사업자';
    const sponId = document.getElementById('m-spon-id')?.value.trim();
    const pos = document.getElementById('m-pos')?.value || 'left';
    const recId = document.getElementById('m-rec-id')?.value.trim();
    let recName = document.getElementById('m-rec-name')?.value.trim();
    if (recName === '미등록/검색불가') recName = '';

    const joinEl = document.getElementById('m-join-date');
    const firstEl = document.getElementById('m-first-date');
    const lastEl = document.getElementById('m-last-date');
    if (joinEl && typeof window.formatDateMMDD === 'function') window.formatDateMMDD(joinEl, false);
    if (firstEl && typeof window.formatDateMMDD === 'function') window.formatDateMMDD(firstEl, false);
    if (lastEl && typeof window.formatDateMMDD === 'function') window.formatDateMMDD(lastEl, false);

    const joinDate = (joinEl && joinEl.value.trim()) ? window.cleanDateStr(joinEl.value.trim()) : window.getTodayString();

    const histDates = typeof window.getSalesDatesFromHistory === 'function'
        ? window.getSalesDatesFromHistory(newId, joinDate)
        : { first: joinDate, last: joinDate, hasHistory: false };

    const firstSales = histDates.hasHistory
        ? histDates.first
        : ((firstEl && firstEl.value.trim()) ? window.cleanDateStr(firstEl.value.trim()) : joinDate);
    const lastSales = histDates.hasHistory
        ? histDates.last
        : ((lastEl && lastEl.value.trim()) ? window.cleanDateStr(lastEl.value.trim()) : joinDate);

    const code = document.getElementById('m-code')?.value.trim();

    if (!newId || !newName) {
        alert('회원 ID와 이름을 입력해 주세요.');
        return;
    }
    if (window.findMemberNode(newId)) {
        alert('이미 존재하는 회원 ID입니다.');
        return;
    }

    const dbPos = (pos === 'right' || pos === 'B') ? 'B' : 'A';
    const newNode = {
        id: newId, member_id: newId, name: newName, rank, rank_name: rank, type, member_type: type,
        parent_id: window.addPartnerState.isAddingParent ? null : sponId,
        sponsor_id: window.addPartnerState.isAddingParent ? null : sponId,
        position: dbPos,
        recId, recommender_id: recId, recName, recommender_name: recName,
        joinDate, join_date: joinDate,
        firstSales, first_sales_date: firstSales,
        lastSales, last_sales_date: lastSales,
        code, left: null, right: null
    };

    if (window.addPartnerState.isAddingParent) {
        const oldRoot = window.getAbsoluteTopRoot();
        if (pos === 'left') newNode.left = oldRoot;
        else newNode.right = oldRoot;
        window.treeData = newNode;

        if (window.API_BASE && !window.isSimMode) {
            try {
                await fetch(`${window.API_BASE}/api/member`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...newNode, parentId: null, position: 'A' })
                });
                if (oldRoot) {
                    await fetch(`${window.API_BASE}/api/member/${encodeURIComponent(oldRoot.id)}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            name: oldRoot.name, rank: oldRoot.rank, type: oldRoot.type,
                            join_date: oldRoot.joinDate || oldRoot.join_date,
                            parentId: newId, position: dbPos,
                            recId: oldRoot.recId, recName: oldRoot.recName,
                            firstSales: oldRoot.firstSales, lastSales: oldRoot.lastSales,
                            code: oldRoot.code
                        })
                    });
                }
            } catch (err) {
                console.error('상위 파트너 DB 저장 오류:', err);
            }
        }
    } else {
        const sponNode = window.findMemberNode(sponId);
        if (!sponNode) {
            alert('후원인 노드를 찾을 수 없습니다.');
            return;
        }
        if (pos === 'left') {
            if (sponNode.left) {
                alert('해당 후원인의 A라인(좌측)에 이미 파트너가 배치되어 있습니다.');
                return;
            }
            sponNode.left = newNode;
        } else {
            if (sponNode.right) {
                alert('해당 후원인의 B라인(우측)에 이미 파트너가 배치되어 있습니다.');
                return;
            }
            sponNode.right = newNode;
        }

        if (window.API_BASE && !window.isSimMode) {
            try {
                await fetch(`${window.API_BASE}/api/member`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id: newId, member_id: newId, name: newName, rank, type, code,
                        parentId: sponId, parent_id: sponId, sponsor_id: sponId,
                        position: dbPos,
                        recId, recommender_id: recId, recName, recommender_name: recName,
                        joinDate, join_date: joinDate,
                        firstSales, first_sales_date: firstSales,
                        lastSales, last_sales_date: lastSales
                    })
                });
            } catch (err) {
                console.error('신규 파트너 DB 저장 오류:', err);
            }
        }
    }

    document.getElementById('addPartnerModal').style.display = 'none';
    window.getFlatMembers();
    if (typeof window.reRenderTreeKeepViewport === 'function') window.reRenderTreeKeepViewport();
    else window.renderTree(false);
};

window.addTreeChild = function(e, sponsorId, position) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    window.addPartnerState.sponsorId = sponsorId;
    window.addPartnerState.position = position;
    window.addPartnerState.isAddingParent = false;

    const modal = document.getElementById('addPartnerModal');
    if (modal) {
        modal.style.display = 'flex';
        document.getElementById('m-spon-id').value = sponsorId;
        document.getElementById('m-member-id').value = (window.currentCanvasMode === 'vj' && typeof window.getNextVjAutoId === 'function') ? window.getNextVjAutoId() : '';
        document.getElementById('m-name').value = '';
        document.getElementById('m-rec-id').value = '';
        document.getElementById('m-rec-name').value = '';

        const posSelect = document.getElementById('m-pos');
        if (posSelect) posSelect.value = (position === 'left' || position === 'A라인') ? posSelect.options[0].value : posSelect.options[1].value;

        const today = window.getTodayString();
        ['m-join-date', 'm-first-date', 'm-last-date'].forEach(id => {
            let el = document.getElementById(id);
            if (el) el.value = today;
        });
        if (typeof window.updateModalCodeByPos === 'function') window.updateModalCodeByPos();
    }
};

window.addParentPartner = function(e, rootId) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    window.addPartnerState.sponsorId = rootId;
    window.addPartnerState.isAddingParent = true;

    const modal = document.getElementById('addPartnerModal');
    if (modal) {
        modal.style.display = 'flex';
        document.getElementById('m-spon-id').value = rootId;
        document.getElementById('m-member-id').value = (window.currentCanvasMode === 'vj' && typeof window.getNextVjAutoId === 'function') ? window.getNextVjAutoId() : '';
        document.getElementById('m-name').value = '';
        document.getElementById('m-rec-id').value = '';
        document.getElementById('m-rec-name').value = '';

        const today = window.getTodayString();
        ['m-join-date', 'm-first-date', 'm-last-date'].forEach(id => {
            let el = document.getElementById(id);
            if (el) el.value = today;
        });
        if (typeof window.updateModalCodeByPos === 'function') window.updateModalCodeByPos();
    }
};

window.ensureFrontLayerStyle = function() {
    if (document.getElementById('widget-front-layer-style')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'widget-front-layer-style';
    styleEl.innerHTML = `
        #filterWidget.is-front-widget,
        #perfWidget.is-front-widget {
            z-index: 2147483600 !important;
        }
        #filterWidget.is-back-widget,
        #perfWidget.is-back-widget {
            z-index: 900 !important;
        }
        #bonusDetailModal, #memberEditModal, #addPartnerModal, #partnerModal {
            z-index: 2147483645 !important;
        }
    `;
    document.head.appendChild(styleEl);
};

window.bringWidgetToFront = function(activeEl) {
    if (!activeEl) return;
    window.ensureFrontLayerStyle();

    const fw = document.getElementById('filterWidget');
    const pw = document.getElementById('perfWidget');

    if (fw && fw.parentElement !== document.body) {
        document.body.appendChild(fw);
    }

    const applyFront = () => {
        if (activeEl === fw || activeEl.id === 'filterWidget') {
            if (pw) {
                pw.classList.remove('is-front-widget');
                pw.classList.add('is-back-widget');
                pw.style.setProperty('z-index', '900', 'important');
            }
            if (fw) {
                fw.classList.remove('is-back-widget');
                fw.classList.add('is-front-widget');
                fw.style.setProperty('z-index', '2147483600', 'important');
            }
        } else if (activeEl === pw || activeEl.id === 'perfWidget') {
            if (fw) {
                fw.classList.remove('is-front-widget');
                fw.classList.add('is-back-widget');
                fw.style.setProperty('z-index', '900', 'important');
            }
            if (pw) {
                pw.classList.remove('is-back-widget');
                pw.classList.add('is-front-widget');
                pw.style.setProperty('z-index', '2147483600', 'important');
            }
        }
    };

    applyFront();
    setTimeout(applyFront, 0);
    setTimeout(applyFront, 30);
};

window.bindWidgetFrontEvents = function() {
    window.ensureFrontLayerStyle();
    if (window._globalWidgetFocusBound) return;
    window._globalWidgetFocusBound = true;

    const handlePointerEvent = function(e) {
        const clickedFilter = e.target.closest('#filterWidget');
        if (clickedFilter) {
            window.bringWidgetToFront(clickedFilter);
            return;
        }
        const clickedPerf = e.target.closest('#perfWidget');
        if (clickedPerf) {
            window.bringWidgetToFront(clickedPerf);
            return;
        }
    };

    document.addEventListener('mousedown', handlePointerEvent, true);
    document.addEventListener('mouseup', handlePointerEvent, true);
    document.addEventListener('click', handlePointerEvent, true);
    document.addEventListener('touchstart', handlePointerEvent, { passive: true, capture: true });
};

window.getSalesMemberLine = function(memberId) {
    if (!memberId) return '-';
    const targetNorm = String(memberId).trim().toLowerCase().replace(/^v[kj]-?/, '');

    let baseNode = window.currentSelectedId ? window.findMemberNode(window.currentSelectedId) : null;
    if (!baseNode && window.treeData) {
        baseNode = Array.isArray(window.treeData) ? window.treeData[0] : window.treeData;
    }

    if (baseNode && baseNode.id) {
        const baseNorm = String(baseNode.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (targetNorm === baseNorm) return '본인';

        if (typeof window.getSublinePartnerSets === 'function') {
            const { setA, setB } = window.getSublinePartnerSets(baseNode);
            if (setA.has(targetNorm)) return 'A라인';
            if (setB.has(targetNorm)) return 'B라인';
        }
    }

    const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(memberId) : null;
    if (mNode) {
        const pos = String(mNode.position || '').trim().toUpperCase();
        if (pos === 'A' || pos === 'LEFT') return 'A라인';
        if (pos === 'B' || pos === 'RIGHT') return 'B라인';
    }
    return '-';
};

window.initFilterWidget = function() {
    window.bindWidgetFrontEvents();
    if (document.getElementById('filterWidget')) return;

    const savedH = parseInt(localStorage.getItem('filterWidgetSavedHeight') || '420', 10);
    const initialHeight = (!isNaN(savedH) && savedH >= 240) ? Math.min(savedH, window.innerHeight - 60) : 420;

    const widgetHTML = `
        <div id="filterWidget" class="widget filter-widget is-front-widget" style="display: none; flex-direction: column; position: fixed; top: 100px; right: 20px; width: 510px; min-width: 510px; max-width: 510px; height: ${initialHeight}px; min-height: 240px; max-height: 88vh; box-sizing: border-box !important; resize: none !important; background: #1f2937; border: 1px solid #374151; border-radius: 10px; color: #fff; z-index: 2147483600 !important; box-shadow: 0 10px 25px rgba(0,0,0,0.5); overflow: hidden;">
            <div class="widget-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #111827; border-bottom: 1px solid #374151; cursor: move; box-sizing: border-box; user-select: none; flex-shrink: 0;">
                <div style="display: flex; align-items: center; gap: 8px; font-weight: bold; color: #60a5fa;">
                    <span>🔍</span>
                    <span>매출 기간 검색</span>
                </div>
                <button class="icon-btn-mac close" onclick="window.closeWidgetGlobal(event, 'filterWidget', 'chk-filter-widget')" title="닫기">
                    <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
            </div>
            <div style="padding: 12px 14px 8px 14px; box-sizing: border-box; display: flex; flex-direction: column; flex: 1; overflow: hidden;">
                <div style="display: flex; justify-content: space-between; align-items: center; background: #111827; padding: 6px 10px; border-radius: 4px; border: 1px solid #374151; margin-bottom: 8px; font-size: 11px; box-sizing: border-box; flex-shrink: 0;">
                    <span style="color: #9ca3af;">적용 기간 (헤더 연동)</span>
                    <span id="filter-active-period-label" style="color: #60a5fa; font-weight: bold;">-</span>
                </div>
                <div id="filter-summary" style="font-size: 11.5px; color: #10b981; font-weight: bold; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                    <span id="filter-count-text">검색 결과: 0건</span>
                    <div>
                        <span id="filter-total-cv" style="color: #60a5fa;">총 0 CV</span>
                        <span style="color: #4b5563; margin: 0 4px;">/</span>
                        <span id="filter-total-pv" style="color: #10b981;">총 0 PV</span>
                    </div>
                </div>
                <div class="table-scroll-container" style="flex: 1; overflow-y: auto; border: 1px solid #374151; border-radius: 4px; background: #111827; box-sizing: border-box;">
                    <table style="width: 100%; border-collapse: collapse; font-size: 11px; text-align: left; table-layout: fixed; user-select: none;">
                        <colgroup>
                            <col style="width: 36px;">
                            <col style="width: 76px;">
                            <col style="width: 84px;">
                            <col style="width: 64px;">
                            <col style="width: 52px;">
                            <col style="width: auto;">
                            <col style="width: auto;">
                        </colgroup>
                        <thead style="background: #1f2937; position: sticky; top: 0; color: #9ca3af; z-index: 2;">
                            <tr>
                                <th onclick="window.resetFilterRowStates()" title="클릭 시 선택/제외 전체 초기화" style="padding: 6px 2px; border-bottom: 1px solid #374151; text-align: center; cursor: pointer; color: #60a5fa;">선택</th>
                                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: center;">일자</th>
                                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: center;">회원ID</th>
                                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: center;">이름</th>
                                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: center;">라인</th>
                                <th style="padding: 6px 6px; border-bottom: 1px solid #374151; text-align: right;">CV</th>
                                <th style="padding: 6px 6px; border-bottom: 1px solid #374151; text-align: right;">PV</th>
                            </tr>
                        </thead>
                        <tbody id="filter-sales-tbody">
                            <tr>
                                <td colspan="7" style="padding: 20px; text-align: center; color: #6b7280;">상단 헤더의 기간을 기준으로 데이터가 출력됩니다.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            <div id="filter-resize-handle" title="위아래로 드래그하여 창 높이를 조절하세요 (높이 자동 기억)" style="height: 12px; background: #111827; border-top: 1px solid #374151; cursor: ns-resize; display: flex; align-items: center; justify-content: center; flex-shrink: 0; user-select: none;">
                <div style="width: 36px; height: 3px; background: #4b5563; border-radius: 2px;"></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', widgetHTML);
};

window.filterCurrentRows = [];
window.filterRowClickTimer = null;

window.toggleFilterRowSelect = function(event, idx) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const row = window.filterCurrentRows[idx];
    if (!row) return;
    row.state = (row.state === 'selected') ? 'none' : 'selected';
    window.renderFilterRowsAndTotals();
};

window.handleFilterRowDblClick = function(event, idx) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (window.filterRowClickTimer) { clearTimeout(window.filterRowClickTimer); window.filterRowClickTimer = null; }
    const row = window.filterCurrentRows[idx];
    if (!row) return;
    row.state = (row.state === 'excluded') ? 'none' : 'excluded';
    window.renderFilterRowsAndTotals();
};

window.handleFilterRowSingleClick = function(event, memberId) {
    if (window.filterRowClickTimer) clearTimeout(window.filterRowClickTimer);
    window.filterRowClickTimer = setTimeout(() => {
        if (typeof window.executeNodeSingleClick === 'function' && memberId && memberId !== '-') {
            window.executeNodeSingleClick(memberId);
        }
        const fw = document.getElementById('filterWidget');
        if (fw) window.bringWidgetToFront(fw);
        window.filterRowClickTimer = null;
    }, 220);
};

window.resetFilterRowStates = function() {
    if (!Array.isArray(window.filterCurrentRows)) return;
    window.filterCurrentRows.forEach(r => { r.state = 'none'; });
    window.renderFilterRowsAndTotals();
};

window.renderFilterRowsAndTotals = function() {
    const tbody = document.getElementById('filter-sales-tbody');
    const summaryEl = document.getElementById('filter-summary');
    const totalCvEl = document.getElementById('filter-total-cv');
    const totalPvEl = document.getElementById('filter-total-pv');
    if (!tbody) return;

    const rows = window.filterCurrentRows || [];
    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding: 20px; text-align: center; color: #9ca3af;">해당 기간의 매출 내역이 없습니다.</td></tr>`;
        if (summaryEl && summaryEl.firstElementChild) summaryEl.firstElementChild.innerText = `검색 결과: 0건`;
        if (totalCvEl) totalCvEl.innerText = `총 0 CV`;
        if (totalPvEl) totalPvEl.innerText = `총 0 PV`;
        return;
    }

    const selectedRows = rows.filter(r => r.state === 'selected');
    const excludedRows = rows.filter(r => r.state === 'excluded');
    const hasSelection = selectedRows.length > 0;
    const targetSumRows = hasSelection ? selectedRows : rows.filter(r => r.state !== 'excluded');

    let sumCv = 0, sumPv = 0;
    targetSumRows.forEach(r => { sumCv += r.cv; sumPv += r.pv; });

    let rowsHtml = '';
    rows.forEach((r, idx) => {
        const isSelected = r.state === 'selected';
        const isExcluded = r.state === 'excluded';
        let boxHtml = isSelected
            ? `<div style="width: 16px; height: 16px; margin: 0 auto; border-radius: 3px; background: #3b82f6; border: 1px solid #60a5fa; color: #fff; font-size: 11px; font-weight: bold; line-height: 15px; text-align: center;">✓</div>`
            : (isExcluded
                ? `<div style="width: 16px; height: 16px; margin: 0 auto; border-radius: 3px; background: rgba(239,68,68,0.2); border: 1px solid #ef4444; color: #ef4444; font-size: 11px; font-weight: bold; line-height: 15px; text-align: center;">✕</div>`
                : `<div style="width: 16px; height: 16px; margin: 0 auto; border-radius: 3px; background: #1f2937; border: 1px solid #4b5563;"></div>`);

        const rowBg = isSelected ? 'rgba(59, 130, 246, 0.16)' : (isExcluded ? 'rgba(239, 68, 68, 0.08)' : 'transparent');
        const textDeco = isExcluded ? 'line-through' : 'none';
        const rowOpacity = isExcluded ? '0.45' : '1';

        rowsHtml += `
            <tr onclick="window.handleFilterRowSingleClick(event, '${r.mId}')"
                ondblclick="window.handleFilterRowDblClick(event, ${idx})"
                style="border-bottom: 1px solid #1f2937; cursor: pointer; background: ${rowBg}; text-decoration: ${textDeco}; opacity: ${rowOpacity};">
                <td onclick="window.toggleFilterRowSelect(event, ${idx})" style="padding: 6px 2px; text-align: center; cursor: pointer;">${boxHtml}</td>
                <td style="padding: 6px 4px; color: #d1d5db; text-align: center;">${r.dStr}</td>
                <td style="padding: 6px 4px; color: #60a5fa; font-weight: bold; text-align: center;">${r.mId}</td>
                <td style="padding: 6px 4px; color: #fff; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${r.mName}</td>
                <td style="padding: 6px 4px; color: ${r.lineColor}; font-weight: bold; text-align: center;">${r.lineLabel}</td>
                <td style="padding: 6px 6px; color: #60a5fa; font-weight: bold; text-align: right;">${r.cv.toLocaleString('ko-KR')}</td>
                <td style="padding: 6px 6px; color: #10b981; font-weight: bold; text-align: right;">${r.pv.toLocaleString('ko-KR')}</td>
            </tr>
        `;
    });

    tbody.innerHTML = rowsHtml;
    if (summaryEl && summaryEl.firstElementChild) {
        summaryEl.firstElementChild.innerText = hasSelection
            ? `선택 합계: ${selectedRows.length}건 (전체 ${rows.length}건)`
            : `검색 결과: ${targetSumRows.length}건`;
    }
    if (totalCvEl) totalCvEl.innerText = `총 ${sumCv.toLocaleString('ko-KR')} CV`;
    if (totalPvEl) totalPvEl.innerText = `총 ${sumPv.toLocaleString('ko-KR')} PV`;
};

window.searchPeriodSales = function() {
    window.bindWidgetFrontEvents();
    const tbody = document.getElementById('filter-sales-tbody');
    if (!tbody) return;
    window.renderFilterRowsAndTotals();
};

// ============================================================================
// [08] 보너스 내역 팝업 모달창 제어
// ============================================================================
window.matchingEditState = {
    targetId: '', termLabel: '', periodKey: '', startDate: '', endDate: '', memberHistRank: '', rows: []
};

window.closeBonusDetailModal = function() {
    const modal = document.getElementById('bonusDetailModal');
    if (modal) modal.style.display = 'none';
};

window.initBonusModalResizeAndMemory = function() {
    const modal = document.getElementById('bonusDetailModal');
    if (!modal) return;

    modal.style.setProperty('box-sizing', 'border-box', 'important');
    const savedW = parseInt(localStorage.getItem('bs_bonus_modal_width') || '740', 10);
    const savedH = parseInt(localStorage.getItem('bs_bonus_modal_height') || '500', 10);
    const initW = (!isNaN(savedW) && savedW >= 560) ? Math.min(savedW, window.innerWidth - 40) : 740;
    const initH = (!isNaN(savedH) && savedH >= 320) ? Math.min(savedH, window.innerHeight - 60) : 500;

    modal.style.width = `${initW}px`;
    modal.style.height = `${initH}px`;
    modal.style.minWidth = '560px';
    modal.style.minHeight = '320px';
    modal.style.maxWidth = 'none';
    modal.style.maxHeight = 'none';
    modal.style.resize = 'none';

    if (modal.dataset.resizeBound === 'true') return;
    modal.dataset.resizeBound = 'true';

    let resizeMode = null;
    let startX = 0, startY = 0, startW = 0, startH = 0;

    const rightHandle = document.createElement('div');
    rightHandle.style.cssText = 'position:absolute; top:40px; right:0; width:8px; height:calc(100% - 40px); cursor:ew-resize; z-index:100;';
    const bottomHandle = document.createElement('div');
    bottomHandle.style.cssText = 'position:absolute; bottom:0; left:0; width:100%; height:8px; cursor:ns-resize; z-index:100;';
    const cornerHandle = document.createElement('div');
    cornerHandle.style.cssText = 'position:absolute; bottom:0; right:0; width:16px; height:16px; cursor:nwse-resize; z-index:101; display:flex; align-items:flex-end; justify-content:flex-end; padding:2px; box-sizing:border-box;';
    cornerHandle.innerHTML = `<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#60a5fa" stroke-width="1.5"><line x1="9" y1="1" x2="1" y2="9"></line><line x1="9" y1="5" x2="5" y2="9"></line></svg>`;

    modal.appendChild(rightHandle);
    modal.appendChild(bottomHandle);
    modal.appendChild(cornerHandle);

    const startResize = (e, mode) => {
        e.preventDefault(); e.stopPropagation();
        resizeMode = mode;
        startX = e.clientX; startY = e.clientY;
        startW = parseFloat(modal.style.width) || modal.offsetWidth;
        startH = parseFloat(modal.style.height) || modal.offsetHeight;
        document.body.style.userSelect = 'none';
    };

    rightHandle.addEventListener('mousedown', (e) => startResize(e, 'w'));
    bottomHandle.addEventListener('mousedown', (e) => startResize(e, 'h'));
    cornerHandle.addEventListener('mousedown', (e) => startResize(e, 'wh'));

    window.addEventListener('mousemove', (e) => {
        if (!resizeMode) return;
        if (resizeMode === 'w' || resizeMode === 'wh') {
            modal.style.width = `${Math.round(Math.max(560, Math.min(window.innerWidth - 30, startW + (e.clientX - startX))))}px`;
        }
        if (resizeMode === 'h' || resizeMode === 'wh') {
            modal.style.height = `${Math.round(Math.max(320, Math.min(window.innerHeight - 30, startH + (e.clientY - startY))))}px`;
        }
    });

    window.addEventListener('mouseup', () => {
        if (!resizeMode) return;
        resizeMode = null;
        document.body.style.userSelect = '';
        localStorage.setItem('bs_bonus_modal_width', String(Math.round(parseFloat(modal.style.width) || modal.offsetWidth)));
        localStorage.setItem('bs_bonus_modal_height', String(Math.round(parseFloat(modal.style.height) || modal.offsetHeight)));
    });
};

window.formatMatchingPartnerInputId = function(inputEl) {
    if (!inputEl) return;
    const isVj = (window.currentCanvasMode === 'vj');
    let raw = String(inputEl.value || '').toUpperCase().replace(/[^0-9A-Z-]/g, '');
    let digits = raw.replace(/^V[KJ]-?/, '').replace(/[^0-9]/g, '');
    if (digits.length > 0) {
        inputEl.value = isVj ? `VJ-${digits.padStart(3, '0')}` : `VK-${digits}`;
    } else {
        inputEl.value = isVj ? 'VJ-' : 'VK-';
    }
};

window.loadMatchingOverridesForTarget = async function(targetId) {
    if (!targetId) return {};
    const normTarget = String(targetId).trim().toUpperCase();
    const localKey = `bs_matching_overrides_${normTarget}`;
    const baseRank = typeof window.getBaseBusinessRankName === 'function' ? window.getBaseBusinessRankName() : 'GUEST';
    let overrideMap = {};

    try {
        const savedStr = localStorage.getItem(localKey);
        if (savedStr) overrideMap = JSON.parse(savedStr) || {};
    } catch (e) {}

    if (window.API_BASE) {
        try {
            const res = await fetch(`${window.API_BASE}/api/matching-overrides?targetId=${encodeURIComponent(normTarget)}`);
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok && Array.isArray(data.rows)) {
                    const dbGrouped = {};
                    data.rows.forEach(r => {
                        const pk = r.period_key;
                        if (!dbGrouped[pk]) dbGrouped[pk] = [];
                        dbGrouped[pk].push({
                            gen: Number(r.applied_gen || 1),
                            rawGen: Number(r.raw_gen || r.applied_gen || 1),
                            genLabel: `${r.applied_gen || 1}세대`,
                            member_id: r.partner_member_id,
                            name: r.partner_name || '-',
                            rank: r.partner_hist_rank || baseRank,
                            teamBonus: Number(r.partner_team_bonus || 0),
                            rate: Number(r.applied_rate || 0),
                            matchingAmount: Number(r.matching_amount || 0),
                            isManualOverride: true
                        });
                    });
                    if (Object.keys(dbGrouped).length > 0) {
                        overrideMap = { ...overrideMap, ...dbGrouped };
                        localStorage.setItem(localKey, JSON.stringify(overrideMap));
                    }
                }
            }
        } catch (err) {}
    }

    window.cachedMatchingOverrides = window.cachedMatchingOverrides || {};
    window.cachedMatchingOverrides[normTarget] = overrideMap;
    return overrideMap;
};

window.lookupPartnerForMatchingRow = function(idx, rawInputId) {
    const st = window.matchingEditState;
    if (!st || !st.rows[idx]) return;

    const isVj = (window.currentCanvasMode === 'vj');
    let cleanId = String(rawInputId || '').trim().toUpperCase();
    const digits = cleanId.replace(/^V[KJ]-?/, '').replace(/[^0-9]/g, '');
    if (digits) cleanId = isVj ? `VJ-${digits.padStart(3, '0')}` : `VK-${digits}`;

    const row = st.rows[idx];
    row.member_id = cleanId;

    if (!digits) {
        row.name = '-'; row.rank = '-'; row.teamBonus = 0; row.matchingAmount = 0;
        window.renderMatchingEditorTable();
        return;
    }

    const baseRank = typeof window.getBaseBusinessRankName === 'function' ? window.getBaseBusinessRankName() : 'GUEST';
    const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(cleanId) : null;
    const normId = digits.toLowerCase();

    const teamMap = window.lastAllMembersTeamBonusMap instanceof Map ? window.lastAllMembersTeamBonusMap : null;
    const partnerPeriodMap = teamMap ? (teamMap.get(normId) || teamMap.get(cleanId.toLowerCase())) : null;
    const periodInfo = (partnerPeriodMap && st.periodKey) ? partnerPeriodMap[st.periodKey] : null;

    row.name = mNode ? (mNode.name || '-') : '-';
    row.rank = periodInfo && periodInfo.historicalRank ? periodInfo.historicalRank : (mNode ? (mNode.rank || baseRank) : baseRank);
    row.teamBonus = periodInfo && typeof periodInfo.teamBonus === 'number' ? periodInfo.teamBonus : 0;

    const myMatchRates = typeof window.getMatchingBonusRates === 'function' ? window.getMatchingBonusRates(st.memberHistRank) : {};
    const genNum = Number(row.gen || 1);
    row.rate = genNum > 0 ? (myMatchRates[genNum] || 0) : 0;
    row.matchingAmount = Math.floor((row.teamBonus || 0) * row.rate);

    window.renderMatchingEditorTable();
};

window.changeMatchingRowGen = function(idx, newGenVal) {
    const st = window.matchingEditState;
    if (!st || !st.rows[idx]) return;
    const genNum = parseInt(newGenVal, 10) || 0;
    const myMatchRates = typeof window.getMatchingBonusRates === 'function' ? window.getMatchingBonusRates(st.memberHistRank) : {};
    const row = st.rows[idx];
    row.gen = genNum;
    row.genLabel = genNum > 0 ? `${genNum}세대` : '제외';
    row.rate = genNum > 0 ? (myMatchRates[genNum] || 0) : 0;
    row.matchingAmount = genNum > 0 ? Math.floor((row.teamBonus || 0) * row.rate) : 0;
    window.renderMatchingEditorTable();
};

window.addMatchingEditorRow = function() {
    const st = window.matchingEditState;
    if (!st) return;
    const myMatchRates = typeof window.getMatchingBonusRates === 'function' ? window.getMatchingBonusRates(st.memberHistRank) : {};
    const isVj = (window.currentCanvasMode === 'vj');
    st.rows.push({
        gen: 1, rawGen: 1, genLabel: '1세대',
        member_id: isVj ? 'VJ-' : 'VK-', name: '-', rank: '-',
        teamBonus: 0, rate: myMatchRates[1] || 0, matchingAmount: 0, isNewRow: true
    });
    window.renderMatchingEditorTable();
};

window.removeMatchingEditorRow = function(idx) {
    const st = window.matchingEditState;
    if (!st || !Array.isArray(st.rows)) return;
    st.rows.splice(idx, 1);
    window.renderMatchingEditorTable();
};

window.renderMatchingEditorTable = function() {
    const tbodyEl = document.getElementById('b-detail-tbody');
    if (!tbodyEl) return;

    const st = window.matchingEditState;
    const myMatchRates = typeof window.getMatchingBonusRates === 'function' ? window.getMatchingBonusRates(st.memberHistRank) : {};

    let rowsHtml = '';
    let totalPartnerTeamBonus = 0;
    let totalMatchingBonus = 0;

    if (!st.rows || st.rows.length === 0) {
        rowsHtml = `<tr><td colspan="8" style="padding:18px; color:#9ca3af; text-align:center;">매칭 대상 내역이 없습니다. 하단의 <b>[+ 파트너 행 추가]</b> 버튼을 눌러 추가할 수 있습니다.</td></tr>`;
    } else {
        st.rows.forEach((item, idx) => {
            const genNum = Number(item.gen ?? 1);
            const rateVal = genNum > 0 ? (myMatchRates[genNum] ?? item.rate ?? 0) : 0;
            item.rate = rateVal;
            item.matchingAmount = genNum > 0 ? Math.floor((item.teamBonus || 0) * rateVal) : 0;

            if (genNum > 0) {
                totalPartnerTeamBonus += (item.teamBonus || 0);
                totalMatchingBonus += (item.matchingAmount || 0);
            }

            const rateStr = (rateVal * 100).toFixed(1).replace(/\.0$/, '') + '%';
            const rawGenHint = (item.rawGen && item.rawGen !== genNum) ? `<div style="color:#9ca3af; font-size:9.5px;">(원 ${item.rawGen}대)</div>` : '';

            let genOptionsHtml = `<option value="0" ${genNum === 0 ? 'selected' : ''}>제외(0%)</option>`;
            for (let g = 1; g <= 5; g++) {
                const gRate = myMatchRates[g] || 0;
                const gPct = (gRate * 100).toFixed(1).replace(/\.0$/, '');
                genOptionsHtml += `<option value="${g}" ${genNum === g ? 'selected' : ''}>${g}세대 (${gPct}%)</option>`;
            }

            rowsHtml += `
                <tr style="border-bottom:1px solid #374151; ${genNum === 0 ? 'opacity:0.45;' : ''}">
                    <td style="padding:5px 4px; text-align:center;">
                        <select onchange="window.changeMatchingRowGen(${idx}, this.value)" style="background:#111827; border:1px solid #4b5563; color:#fbbf24; font-weight:bold; border-radius:4px; padding:3px 4px; font-size:11px; cursor:pointer;">${genOptionsHtml}</select>
                        ${rawGenHint}
                    </td>
                    <td style="padding:5px 4px; text-align:center;">
                        <input type="text" class="match-partner-id-input" value="${item.member_id || 'VK-'}" oninput="window.formatMatchingPartnerInputId(this)" onblur="window.lookupPartnerForMatchingRow(${idx}, this.value)" onkeydown="if(event.key==='Enter'){ this.blur(); }" style="width:92px; text-align:center; background:#111827; border:1px solid #4b5563; color:#60a5fa; font-weight:bold; padding:4px; border-radius:4px; font-size:11px;">
                    </td>
                    <td style="padding:5px 4px; color:#fff; font-weight:bold; text-align:center;">${item.name || '-'}</td>
                    <td style="padding:5px 4px; color:#10b981; font-weight:bold; text-align:center;">${item.rank || '-'}</td>
                    <td style="padding:5px 6px; color:#60a5fa; font-weight:bold; text-align:right;">${(item.teamBonus || 0).toLocaleString('ko-KR')} 원</td>
                    <td style="padding:5px 4px; color:#f59e0b; font-weight:bold; text-align:center;">${rateStr}</td>
                    <td style="padding:5px 6px; color:#10b981; font-weight:bold; text-align:right;">${(item.matchingAmount || 0).toLocaleString('ko-KR')} 원</td>
                    <td style="padding:5px 4px; text-align:center;"><button onclick="window.removeMatchingEditorRow(${idx})" style="background:transparent; border:none; color:#ef4444; font-weight:bold; font-size:14px; cursor:pointer;">✕</button></td>
                </tr>
            `;
        });
    }

    const activeCount = (st.rows || []).filter(r => Number(r.gen) > 0 && r.name && r.name !== '-').length;
    rowsHtml += `
        <tr style="background:#111827; font-weight:bold; border-top:2px solid #374151;">
            <td colspan="4" style="padding:8px; text-align:center; color:#9ca3af;">합 계 (${activeCount}명 적용)</td>
            <td style="padding:8px 6px; text-align:right; color:#60a5fa;">${totalPartnerTeamBonus.toLocaleString('ko-KR')} 원</td>
            <td style="padding:8px 4px; text-align:center; color:#f59e0b;">-</td>
            <td style="padding:8px 6px; text-align:right; color:#fbbf24; font-size:12px;">${totalMatchingBonus.toLocaleString('ko-KR')} 원</td>
            <td></td>
        </tr>
        <tr style="background:#1f2937;">
            <td colspan="8" style="padding:10px 8px; text-align:right;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <button onclick="window.addMatchingEditorRow()" style="background:#2563eb; color:#fff; border:none; padding:6px 12px; border-radius:4px; font-size:11.5px; font-weight:bold; cursor:pointer;">+ 파트너 행 추가</button>
                    <div style="display:flex; gap:8px;">
                        <button onclick="window.resetMatchingOverrideToAuto()" style="background:#4b5563; color:#fff; border:none; padding:6px 12px; border-radius:4px; font-size:11.5px; cursor:pointer;">🔄 자동계산 복원</button>
                        <button onclick="window.saveMatchingOverridesToDB()" style="background:#10b981; color:#fff; border:none; padding:6px 14px; border-radius:4px; font-size:11.5px; font-weight:bold; cursor:pointer;">💾 TiDB 저장 및 시뮬레이터 반영</button>
                    </div>
                </div>
            </td>
        </tr>
    `;
    tbodyEl.innerHTML = rowsHtml;
};

window.saveMatchingOverridesToDB = async function() {
    const st = window.matchingEditState;
    if (!st || !st.targetId || !st.periodKey) return;
    const validRows = (st.rows || []).filter(r => String(r.member_id || '').replace(/[^0-9]/g, '').length > 0 && Number(r.gen) > 0);
    const normTarget = String(st.targetId).trim().toUpperCase();
    const localKey = `bs_matching_overrides_${normTarget}`;

    let savedMap = {};
    try { savedMap = JSON.parse(localStorage.getItem(localKey) || '{}'); } catch (e) {}
    savedMap[st.periodKey] = validRows.map(r => ({ ...r, isManualOverride: true }));
    localStorage.setItem(localKey, JSON.stringify(savedMap));

    window.cachedMatchingOverrides = window.cachedMatchingOverrides || {};
    window.cachedMatchingOverrides[normTarget] = savedMap;

    if (window.API_BASE) {
        try {
            await fetch(`${window.API_BASE}/api/matching-overrides`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_member_id: normTarget, period_key: st.periodKey, period_label: st.termLabel, rows: validRows })
            });
        } catch (err) {}
    }

    if (typeof window.calculateLocalPerformance === 'function') {
        await window.calculateLocalPerformance(st.targetId);
    }
    alert(`✅ [${st.termLabel}] 추천매칭보너스 편집 내역이 저장되어 시뮬레이터에 반영되었습니다.`);
};

window.resetMatchingOverrideToAuto = async function() {
    const st = window.matchingEditState;
    if (!st || !st.targetId || !st.periodKey) return;
    const normTarget = String(st.targetId).trim().toUpperCase();
    const localKey = `bs_matching_overrides_${normTarget}`;

    try {
        const savedMap = JSON.parse(localStorage.getItem(localKey) || '{}');
        delete savedMap[st.periodKey];
        localStorage.setItem(localKey, JSON.stringify(savedMap));
        if (window.cachedMatchingOverrides && window.cachedMatchingOverrides[normTarget]) {
            delete window.cachedMatchingOverrides[normTarget][st.periodKey];
        }
    } catch (e) {}

    if (window.API_BASE) {
        try {
            await fetch(`${window.API_BASE}/api/matching-overrides?targetId=${encodeURIComponent(normTarget)}&periodKey=${encodeURIComponent(st.periodKey)}`, { method: 'DELETE' });
        } catch (err) {}
    }

    if (typeof window.calculateLocalPerformance === 'function') {
        await window.calculateLocalPerformance(st.targetId);
    }
    window.openBonusDetailModal(st.targetId, st.termLabel, st.startDate, st.endDate, 'matchBonus');
};

window.openBonusDetailModal = function(targetId, termLabel, startDate, endDate, bonusType) {
    const modal = document.getElementById('bonusDetailModal');
    const summaryEl = document.getElementById('b-detail-summary');
    const logicEl = document.getElementById('b-detail-logic');
    const theadEl = document.getElementById('b-detail-thead');
    const tbodyEl = document.getElementById('b-detail-tbody');
    if (!modal || !summaryEl || !tbodyEl) return;

    if (typeof window.initBonusModalResizeAndMemory === 'function') window.initBonusModalResizeAndMemory();

    let member = window.findMemberNode(targetId);
    if (!member) return;

    let pRec = null;
    if (Array.isArray(window.perfData)) {
        pRec = window.perfData.find(p =>
            (termLabel && p.periodLabel === termLabel) ||
            (startDate && p.startDate === startDate) ||
            (startDate && p.sortKey === `${startDate.substring(0,7)}-${startDate.endsWith('16') ? '후' : '전'}`)
        );
    }
    if (!pRec) {
        pRec = {
            sortOrderKey: startDate ? `${startDate.substring(0,7)}-${startDate.endsWith('16') ? '2' : '1'}` : '',
            periodLabel: termLabel || '-',
            recDetails: [], matchingDetails: [], details: [],
            levelBonus: 0, carBonus: 0, fastPowerBonus: 0, directBonus: 0, teamBonus: 0, matchingBonus: 0
        };
    }

    const baseRank = typeof window.getBaseBusinessRankName === 'function' ? window.getBaseBusinessRankName() : 'GUEST';
    const memberHistRank = pRec.historicalRank || pRec.appliedMatchRank || member.rank || baseRank;

    let bonusTitle = '', logicText = '', theadHtml = '', rowsHtml = '';
    let colCount = 6;

    if (bonusType === 'recBonus') {
        colCount = 7;
        const recRate = pRec.appliedRecRate !== undefined ? pRec.appliedRecRate : window.getDirectBonusRate(memberHistRank);
        const ratePct = (recRate * 100).toFixed(1).replace(/\.0$/, '');
        bonusTitle = '추천수당 (Direct Bonus)';
        logicText = `💡 <b>계산 로직:</b> 선택 회원(<b>${member.name}</b> / <b>${termLabel} 당시 직급: ${memberHistRank}</b>)이 추천한 파트너의 당기 매출 CV × DB 요율(<b>${ratePct}%</b>)`;
        theadHtml = `<tr><th style="padding:6px; text-align:center;">매출일자</th><th style="padding:6px; text-align:center;">추천파트너 ID</th><th style="padding:6px; text-align:center;">파트너 이름</th><th style="padding:6px; text-align:center;">당시 직급</th><th style="padding:6px; text-align:right;">당기 발생 CV</th><th style="padding:6px; text-align:center;">DB 요율</th><th style="padding:6px; text-align:right;">산출 추천수당</th></tr>`;
        if (pRec.recDetails && pRec.recDetails.length > 0) {
            pRec.recDetails.forEach(det => {
                rowsHtml += `<tr style="border-bottom:1px solid #374151;"><td style="padding:6px; color:#d1d5db; text-align:center;">${det.date || '-'}</td><td style="padding:6px; color:#60a5fa; font-weight:bold; text-align:center;">${det.member_id}</td><td style="padding:6px; color:#fff; font-weight:bold; text-align:center;">${det.name || '-'}</td><td style="padding:6px; color:#d1d5db; text-align:center;">${det.rank || '-'}</td><td style="padding:6px; color:#fff; font-weight:bold; text-align:right;">${(det.cv || 0).toLocaleString('ko-KR')} CV</td><td style="padding:6px; color:#f59e0b; text-align:center;">${((det.rate || 0) * 100).toFixed(1).replace(/\.0$/, '')}%</td><td style="padding:6px; color:#10b981; font-weight:bold; text-align:right;">${(det.bonus || 0).toLocaleString('ko-KR')} 원</td></tr>`;
            });
        }
    } else if (bonusType === 'sponBonus') {
        colCount = 6;
        const teamRate = pRec.appliedTeamRate !== undefined ? pRec.appliedTeamRate : window.getTeamBonusRate(memberHistRank);
        const ratePct = (teamRate * 100).toFixed(1).replace(/\.0$/, '');
        const matchedCV = pRec.matchedCV || 0;
        const prevCarryA = pRec.prevCarryA !== undefined ? pRec.prevCarryA : ((pRec.displayAccACV || 0) + matchedCV - (pRec.a_cv || 0));
        const prevCarryB = pRec.prevCarryB !== undefined ? pRec.prevCarryB : ((pRec.displayAccBCV || 0) + matchedCV - (pRec.b_cv || 0));
        const beforeA = pRec.beforeDeductACV !== undefined ? pRec.beforeDeductACV : (prevCarryA + (pRec.a_cv || 0));
        const beforeB = pRec.beforeDeductBCV !== undefined ? pRec.beforeDeductBCV : (prevCarryB + (pRec.b_cv || 0));

        bonusTitle = '지원수당 (Team / Sponsor Bonus)';
        logicText = `💡 <b>계산 로직:</b> 소실적 공제 CV(<b>${matchedCV.toLocaleString('ko-KR')} CV</b>) × 본인 <b>${termLabel} 당시 직급(${memberHistRank})</b> DB 요율(<b>${ratePct}%</b>)`;
        theadHtml = `<tr><th style="padding:6px; text-align:center;">구분</th><th style="padding:6px; text-align:right;">전기수 누적 CV</th><th style="padding:6px; text-align:right;">이번기수 신규 CV</th><th style="padding:6px; text-align:right;">공제전 누적합산</th><th style="padding:6px; text-align:right;">공제 CV</th><th style="padding:6px; text-align:right;">누적 CV (공제후)</th></tr>`;
        rowsHtml += `
            <tr style="border-bottom:1px solid #374151;"><td style="padding:6px; text-align:center; font-weight:bold; color:#60a5fa;">A라인</td><td style="padding:6px; text-align:right; color:#9ca3af;">${prevCarryA.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#fff; font-weight:bold;">+${(pRec.a_cv || 0).toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#fbbf24; font-weight:bold;">${beforeA.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#ef4444; font-weight:bold;">-${matchedCV.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#10b981; font-weight:bold;">${(pRec.displayAccACV || 0).toLocaleString('ko-KR')}</td></tr>
            <tr style="border-bottom:2px solid #374151;"><td style="padding:6px; text-align:center; font-weight:bold; color:#10b981;">B라인</td><td style="padding:6px; text-align:right; color:#9ca3af;">${prevCarryB.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#fff; font-weight:bold;">+${(pRec.b_cv || 0).toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#fbbf24; font-weight:bold;">${beforeB.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#ef4444; font-weight:bold;">-${matchedCV.toLocaleString('ko-KR')}</td><td style="padding:6px; text-align:right; color:#10b981; font-weight:bold;">${(pRec.displayAccBCV || 0).toLocaleString('ko-KR')}</td></tr>
        `;
    } else if (bonusType === 'matchBonus') {
        const myMatchRates = typeof window.getMatchingBonusRates === 'function' ? window.getMatchingBonusRates(memberHistRank) : {};
        const rateSummary = Object.entries(myMatchRates).filter(([, r]) => r > 0).map(([g, r]) => `${g}세대 ${(r * 100).toFixed(1).replace(/\.0$/, '')}%`).join(', ') || '적용 요율 없음';
        bonusTitle = '추천매칭보너스 (Matching Bonus)';
        logicText = `💡 <b>계산 로직 (본인 ${termLabel} 당시 직급: <span style="color:#10b981;">${memberHistRank}</span> / DB 매칭요율: ${rateSummary})</b>`;
        theadHtml = `<tr><th style="padding:6px; text-align:center;">적용 세대(편집)</th><th style="padding:6px; text-align:center;">파트너 ID</th><th style="padding:6px; text-align:center;">파트너 이름</th><th style="padding:6px; text-align:center;">당시 직급</th><th style="padding:6px; text-align:right;">파트너 지원수당</th><th style="padding:6px; text-align:center;">DB 매칭요율</th><th style="padding:6px; text-align:right;">산출 매칭보너스</th><th style="padding:6px; text-align:center; width:36px;">삭제</th></tr>`;
        window.matchingEditState = {
            targetId: member.id, termLabel: termLabel || pRec.periodLabel || '-',
            periodKey: pRec.sortOrderKey || '', startDate: startDate || pRec.startDate || '',
            endDate: endDate || pRec.endDate || '', memberHistRank: memberHistRank,
            rows: Array.isArray(pRec.matchingDetails) ? pRec.matchingDetails.map(x => ({ ...x })) : []
        };
        summaryEl.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><div><span style="color:#9ca3af;">대상 회원:</span> <strong style="color:#fff;">${member.name} (${member.id})</strong> | <span style="color:#9ca3af;">당시 직급:</span> <strong style="color:#10b981;">${memberHistRank}</strong> | <span style="color:#9ca3af;">기수:</span> <strong style="color:#60a5fa;">${termLabel || pRec.periodLabel || '-'}</strong></div><div><span style="color:#9ca3af;">항목:</span> <strong style="color:#fbbf24;">${bonusTitle}</strong></div></div>`;
        logicEl.innerHTML = logicText;
        theadEl.innerHTML = theadHtml;
        window.renderMatchingEditorTable();
        modal.style.display = 'flex';
        modal.style.setProperty('z-index', '2147483645', 'important');
        return;
    } else if (bonusType === 'dignityBonus') {
        colCount = 5;
        const maintPol = (typeof window.getMaintenanceBonusPolicy === 'function' ? window.getMaintenanceBonusPolicy(memberHistRank) : null) || pRec.maintPolicyInfo || {};
        const reqCv = maintPol.reqSmallCv || 0;
        const condText = reqCv > 0 ? `당기 소실적 CV ${reqCv.toLocaleString('ko-KR')} 이상` : '해당 직급 유지';
        bonusTitle = '품위유지수당 (Maintenance Bonus)';
        logicText = `💡 <b>계산 로직:</b> 본인 <b>${termLabel} 당시 직급(${memberHistRank})</b> 기준 지급 조건(<b>${condText}</b>) 충족 시 지급`;
        theadHtml = `<tr><th style="padding:6px; text-align:center;">대상 기수</th><th style="padding:6px; text-align:center;">당시 직급</th><th style="padding:6px; text-align:right;">당기 소실적 CV</th><th style="padding:6px; text-align:center;">DB 지급 기준</th><th style="padding:6px; text-align:right;">지급 품위유지수당</th></tr>`;
        rowsHtml = `<tr style="border-bottom:1px solid #374151;"><td style="padding:8px; text-align:center; color:#60a5fa; font-weight:bold;">${termLabel || pRec.periodLabel || '-'}</td><td style="padding:8px; text-align:center; color:#10b981; font-weight:bold;">${memberHistRank}</td><td style="padding:8px; text-align:right; color:#fff; font-weight:bold;">${(pRec.matchedCV || 0).toLocaleString('ko-KR')} CV</td><td style="padding:8px; text-align:center; color:#f59e0b;">${condText}</td><td style="padding:8px; text-align:right; color:#fbbf24; font-weight:bold;">${(pRec.levelBonus || 0).toLocaleString('ko-KR')} 원</td></tr>`;
    } else if (bonusType === 'carBonus') {
        colCount = 6;
        bonusTitle = '차량유지비 (Car Maintenance Bonus)';
        logicText = `💡 <b>계산 로직:</b> 당월 전기수와 후기수 연속 조건 달성 시 지급`;
        theadHtml = `<tr><th colspan="6" style="padding:6px; text-align:center;">차량유지비 지급 내역</th></tr>`;
        rowsHtml = `<tr><td colspan="6" style="padding:12px; text-align:center; color:#fbbf24; font-weight:bold;">${(pRec.carBonus || 0).toLocaleString('ko-KR')} 원</td></tr>`;
    } else if (bonusType === 'fastPowerBonus') {
        colCount = 6;
        bonusTitle = '패스트파워보너스 (Fast Power Bonus)';
        logicText = `💡 <b>계산 로직:</b> 전월 Step 1·2·3 달성 내역 기준 익월 전기수에 지급`;
        theadHtml = `<tr><th colspan="6" style="padding:6px; text-align:center;">지급 패스트파워보너스</th></tr>`;
        rowsHtml = `<tr><td colspan="6" style="padding:10px; text-align:center; color:#10b981; font-weight:bold;">${(pRec.fastPowerBonus || 0).toLocaleString('ko-KR')} 원</td></tr>`;
    }

    summaryEl.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><div><span style="color:#9ca3af;">대상 회원:</span> <strong style="color:#fff;">${member.name} (${member.id})</strong> | <span style="color:#9ca3af;">당시 직급:</span> <strong style="color:#10b981;">${memberHistRank}</strong> | <span style="color:#9ca3af;">기수:</span> <strong style="color:#60a5fa;">${termLabel || pRec.periodLabel || '-'}</strong></div><div><span style="color:#9ca3af;">항목:</span> <strong style="color:#fbbf24;">${bonusTitle}</strong></div></div>`;
    logicEl.innerHTML = logicText;
    theadEl.innerHTML = theadHtml;
    tbodyEl.innerHTML = rowsHtml || `<tr><td colspan="${colCount}" style="padding:20px; color:#9ca3af; text-align:center;">산출된 보너스 상세 내역이 없습니다.</td></tr>`;

    modal.style.display = 'flex';
    modal.style.setProperty('z-index', '2147483645', 'important');
};

// ============================================================================
// [09] 계보도 핵심 로직 (VK- 및 VJ- 접두어 완벽 호환 트리 렌더링 & 동적 코드 산정)
// ============================================================================
window.isSameMemberId = function(id1, id2) {
    if (!id1 || !id2) return false;
    const s1 = String(id1).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    const s2 = String(id2).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    return s1 === s2 || String(id1).trim().toLowerCase() === String(id2).trim().toLowerCase();
};

window.getFlatMembers = function() {
    const map = {};
    const visited = new Set();
    function flatten(node) {
        if (!node || !node.id) return;
        let rawId = String(node.id).trim();
        let norm = rawId.toLowerCase().replace(/^v[kj]-?/, '');
        if (visited.has(rawId.toUpperCase())) return;
        visited.add(rawId.toUpperCase());

        map[rawId] = node;
        map[rawId.toUpperCase()] = node;
        map[norm] = node;
        map['VK-' + norm] = node;
        map['VJ-' + norm] = node;
        if (/^\d+$/.test(norm)) {
            map['VJ-' + norm.padStart(3, '0')] = node;
        }

        if (node.left) flatten(typeof node.left === 'object' ? node.left : map[node.left]);
        if (node.right) flatten(typeof node.right === 'object' ? node.right : map[node.right]);
    }
    if (window.treeData) flatten(window.treeData);
    window.flatMembersData = map;
    return map;
};

window.getUniqueMembers = function() {
    const flatMap = window.getFlatMembers();
    const uniqueMap = new Map();
    Object.values(flatMap).forEach(m => {
        if (m && m.id) {
            let key = String(m.id).trim().toUpperCase();
            if (!uniqueMap.has(key)) uniqueMap.set(key, m);
        }
    });
    return Array.from(uniqueMap.values());
};

window.findMemberNode = function(id) {
    if (!id) return null;
    const flatMap = window.getFlatMembers();
    const clean = String(id).trim();
    if (flatMap[clean]) return flatMap[clean];
    if (flatMap[clean.toUpperCase()]) return flatMap[clean.toUpperCase()];

    let norm = clean.toLowerCase().replace(/^v[kj]-?/, '');
    if (flatMap[norm]) return flatMap[norm];
    if (flatMap['VK-' + norm]) return flatMap['VK-' + norm];
    if (flatMap['VJ-' + norm]) return flatMap['VJ-' + norm];
    if (/^\d+$/.test(norm) && flatMap['VJ-' + norm.padStart(3, '0')]) {
        return flatMap['VJ-' + norm.padStart(3, '0')];
    }
    return Object.values(flatMap).find(m => m && window.isSameMemberId(m.id, id)) || null;
};

window.getAbsoluteTopRoot = function() {
    if (window.treeData && window.treeData.id) return window.findMemberNode(window.treeData.id) || window.treeData;
    return Object.values(window.getFlatMembers())[0] || null;
};

function getTagFromCode(codeStr) {
    if (!codeStr || codeStr === 'm') return 'm';
    if (codeStr === 'x') return 'x';
    let parts = String(codeStr).split('-');
    return parts[parts.length - 1] || 'm';
}

window.setDynamicCode = function(id, code) {
    if (!id) return;
    window.dynamicCodes = window.dynamicCodes || {};
    let clean = String(id).trim();
    let norm = clean.toLowerCase().replace(/^v[kj]-?/, '');
    window.dynamicCodes[clean] = code;
    window.dynamicCodes[clean.toUpperCase()] = code;
    window.dynamicCodes[norm] = code;
    window.dynamicCodes['VK-' + norm] = code;
    window.dynamicCodes['VJ-' + norm] = code;
    let node = window.findMemberNode(id);
    if (node) node.code = code;
};

window.getDynamicCode = function(id) {
    if (!id) return '';
    let clean = String(id).trim();
    let norm = clean.toLowerCase().replace(/^v[kj]-?/, '');
    if (window.dynamicCodes && window.dynamicCodes[clean]) return window.dynamicCodes[clean];
    if (window.dynamicCodes && window.dynamicCodes[clean.toUpperCase()]) return window.dynamicCodes[clean.toUpperCase()];
    if (window.dynamicCodes && window.dynamicCodes[norm]) return window.dynamicCodes[norm];
    let node = window.findMemberNode(id);
    return node ? (node.code || '') : '';
};

window.computeDynamicCodes = function(selectedRootId) {
    window.dynamicCodes = {};
    const uniqueMembers = window.getUniqueMembers();
    if (uniqueMembers.length === 0) return;

    let rootNode = selectedRootId ? window.findMemberNode(selectedRootId) : window.getAbsoluteTopRoot();
    if (!rootNode) rootNode = window.getAbsoluteTopRoot();
    if (!rootNode) return;

    uniqueMembers.forEach(m => { m._genFromM = -1; m._branchLine = 'a'; });

    const visited = new Set();
    function traverseFromRoot(node, depth, branchLine) {
        if (!node || !node.id) return;
        let key = String(node.id).trim().toUpperCase();
        if (visited.has(key)) return;
        visited.add(key);

        node._genFromM = depth;
        node._branchLine = branchLine;

        let leftChild = node.left ? (typeof node.left === 'object' ? node.left : window.findMemberNode(node.left)) : null;
        if (leftChild) traverseFromRoot(leftChild, depth + 1, (depth === 0) ? 'a' : branchLine);

        let rightChild = node.right ? (typeof node.right === 'object' ? node.right : window.findMemberNode(node.right)) : null;
        if (rightChild) traverseFromRoot(rightChild, depth + 1, (depth === 0) ? 'b' : branchLine);
    }

    traverseFromRoot(rootNode, 0, 'a');
    window.setDynamicCode(rootNode.id, 'm');

    uniqueMembers.filter(m => m._genFromM < 0).forEach(m => window.setDynamicCode(m.id, 'x'));

    ['a', 'b'].forEach(lineBranch => {
        let lineMembers = uniqueMembers.filter(m => m._genFromM > 0 && m._branchLine === lineBranch).sort((a, b) => {
            let d1 = String(a.joinDate || a.join_date || a.regDate || '').trim();
            let d2 = String(b.joinDate || b.join_date || b.regDate || '').trim();
            if (d1 && d2 && d1 !== d2) return d1.localeCompare(d2);
            if (a._genFromM !== b._genFromM) return a._genFromM - b._genFromM;
            return String(a.id).localeCompare(String(b.id));
        });

        lineMembers.forEach((m, idx) => {
            let gen = m._genFromM;
            let seqNum = idx + 1;
            let myLineTag = `${lineBranch}${seqNum}`;

            let recId = m.recId || m.recommender_id || m.rec_id;
            let recommender = recId ? window.findMemberNode(recId) : null;
            let isRecInSubtree = (recommender && recommender._genFromM >= 0);

            let recTag = isRecInSubtree ? getTagFromCode(window.getDynamicCode(recommender.id) || 'm') : 'x';
            window.setDynamicCode(m.id, `${recTag}-${gen}-${myLineTag}`);
        });
    });
};

window.predictMemberCode = function(recommenderNode, sponsorNode, position) {
    let recTag = 'x';
    if (recommenderNode && recommenderNode._genFromM >= 0) {
        recTag = getTagFromCode(window.getDynamicCode(recommenderNode.id) || 'm');
    }
    let posLine = (position === 'left' || position === 'A라인') ? 'a' : 'b';
    let sponDepth = sponsorNode ? (sponsorNode._genFromM >= 0 ? sponsorNode._genFromM + 1 : 1) : 1;
    let gen = Math.max(1, sponDepth);

    let lineCount = window.getUniqueMembers().filter(m => m._genFromM > 0 && m._branchLine === posLine).length;
    return `${recTag}-${gen}-${posLine}${lineCount + 1}`;
};

window.updateModalCodeByPos = function() {
    const sponId = document.getElementById('m-spon-id')?.value.trim();
    const recId = document.getElementById('m-rec-id')?.value.trim();
    const posVal = document.getElementById('m-pos')?.value;
    const codeEl = document.getElementById('m-code');
    if (codeEl) {
        codeEl.value = window.predictMemberCode(window.findMemberNode(recId), window.findMemberNode(sponId), posVal);
    }
};

window.buildNodeHTML = function(node, visited) {
    if (!visited) visited = new Set();
    if (!node || !node.id) return '';

    let key = String(node.id).trim().toUpperCase();
    if (visited.has(key)) return '';
    visited.add(key);

    let norm = String(node.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
    const jDate = node.joinDate || node.join_date || node.regDate || node.reg_date || '-';
    let salesDates = (window.memberSalesDateMap && window.memberSalesDateMap[norm]) || {};
    const fSales = salesDates.first || node.firstSales || node.firstSalesDate || node.first_sales || node.first_sales_date || '-';
    const lSales = salesDates.last || node.lastSales || node.lastSalesDate || node.last_sales || node.last_sales_date || '-';
    const recNm = node.recName || node.recommender_name || node.recommenderName || node.rec_name || '-';
    const recId = node.recId || node.recommender_id || node.recommenderId || node.rec_id || '-';

    let innerContent = '';
    if (window.cardSettings.code && window.getDynamicCode(node.id)) innerContent += `<div class="t-code" style="font-size:13px; font-weight:bold; color:#60a5fa; margin-bottom:2px; text-align:center;">${window.getDynamicCode(node.id)}</div>`;
    if (window.cardSettings.id) innerContent += `<div class="t-id" style="font-size:13px; font-weight:bold; color:#fff; text-align:center;">${node.id}</div>`;
    if (window.cardSettings.name) innerContent += `<div class="t-common" style="font-size:14px; font-weight:bold; color:#fff;">${node.name}</div>`;
    if (window.cardSettings.rank && node.rank) innerContent += `<div class="t-common">${node.rank}</div>`;
    if (window.cardSettings.type && node.type) innerContent += `<div class="t-common">${node.type}</div>`;

    if (window.cardSettings.joinDate) innerContent += `<div class="t-common" style="font-size:10px; color:#cbd5e1; margin-top:2px;">${jDate}</div>`;
    if (window.cardSettings.recName) innerContent += `<div class="t-detail" style="color:#9ca3af; font-size:10px; margin-top:4px;">${recNm}</div>`;
    if (window.cardSettings.recId) innerContent += `<div class="t-detail" style="color:#9ca3af; font-size:10px;">${recId}</div>`;
    if (window.cardSettings.firstSales) innerContent += `<div class="t-detail" style="color:#9ca3af; font-size:10px; margin-top:2px;">${fSales}</div>`;
    if (window.cardSettings.lastSales) innerContent += `<div class="t-detail" style="color:#9ca3af; font-size:10px; margin-top:2px;">${lSales}</div>`;

    if (!innerContent) innerContent = `<div class="t-id">${node.id}</div>`;

    let topParentBtn = (window.getAbsoluteTopRoot() && window.isSameMemberId(node.id, window.getAbsoluteTopRoot().id))
        ? `<div class="btn-add-parent" title="상위 파트너(최상위) 추가" onclick="window.addParentPartner(event, '${node.id}')">▲</div>` : '';

    const cornerBtns = `
        <div class="corner-btn corner-left" title="A라인(좌측) 하선 신규 생성" onclick="window.addTreeChild(event, '${node.id}', 'left')"></div>
        <div class="corner-btn corner-right" title="B라인(우측) 하선 신규 생성" onclick="window.addTreeChild(event, '${node.id}', 'right')"></div>
    `;

    let html = `<li><div class="node-card" id="card_${node.id}" data-member-id="${node.id}" onclick="window.handleNodeClickLogic('${node.id}')" ondblclick="window.handleNodeDblClickLogic(event, '${node.id}')">${topParentBtn}${innerContent}${cornerBtns}</div>`;

    let childrenHtml = '';
    if (window.treeMode === 'sponsor') {
        let leftChild = node.left ? (typeof node.left === 'object' ? node.left : window.findMemberNode(node.left)) : null;
        let rightChild = node.right ? (typeof node.right === 'object' ? node.right : window.findMemberNode(node.right)) : null;
        if (leftChild) childrenHtml += window.buildNodeHTML(leftChild, visited);
        if (rightChild) childrenHtml += window.buildNodeHTML(rightChild, visited);
    } else if (window.treeMode === 'recommender') {
        window.getUniqueMembers().filter(m => m && !window.isSameMemberId(m.id, node.id) && window.isSameMemberId(m.recId || m.rec_id || m.recommenderId, node.id))
            .forEach(child => { childrenHtml += window.buildNodeHTML(child, visited); });
    }
    if (childrenHtml) html += `<ul>${childrenHtml}</ul>`;
    html += `</li>`;
    return html;
};

window.toggleTreeMode = function() {
    window.treeMode = (window.treeMode === 'recommender') ? 'sponsor' : 'recommender';
    const btn = document.getElementById('toggleTreeBtn');
    if (btn) {
        if (window.treeMode === 'recommender') {
            btn.title = '후원계보도로 전환 (현재: 추천계보도)';
            btn.style.color = '#10b981';
            btn.style.borderColor = '#10b981';
            window.recommenderRootId = window.currentSelectedId || (window.getAbsoluteTopRoot() && window.getAbsoluteTopRoot().id) || null;
        } else {
            btn.title = '추천계보도로 전환 (현재: 후원계보도)';
            btn.style.color = '';
            btn.style.borderColor = '';
        }
    }
    window.renderTree(true);
};

window.renderTree = function(recenter = false) {
    const rootEl = document.getElementById('tree-root');
    if (!rootEl) return;

    if (!window.treeMode) window.treeMode = 'sponsor';

    let rootNode = window.treeMode === 'recommender' ? (window.findMemberNode(window.recommenderRootId) || window.getAbsoluteTopRoot()) : window.treeData;
    if (window.treeMode !== 'recommender') window.computeDynamicCodes(window.currentSelectedId);

    const allSales = typeof window.getAllSalesListFromDB === 'function' ? window.getAllSalesListFromDB() : (window.integrated_sales_history || []);
    window.memberSalesDateMap = window.memberSalesDateMap || {};
    allSales.forEach(s => {
        if (!s || !s.member_id) return;
        let mId = String(s.member_id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        let d = window.cleanDateStr(s.transaction_date || s.date || s.buy_date || s.sales_date || '');
        if (!d) return;
        if (!window.memberSalesDateMap[mId]) window.memberSalesDateMap[mId] = { first: d, last: d };
        else {
            if (d < window.memberSalesDateMap[mId].first) window.memberSalesDateMap[mId].first = d;
            if (d > window.memberSalesDateMap[mId].last) window.memberSalesDateMap[mId].last = d;
        }
    });

    if (!rootNode) return;
    rootEl.innerHTML = `<ul>${window.buildNodeHTML(rootNode, new Set())}</ul>`;

    if (typeof window.updateHeaderLineCount === 'function') {
        window.updateHeaderLineCount(window.currentSelectedId);
    }

    setTimeout(() => {
        if (typeof window.centerRootNode === 'function') window.centerRootNode();
    }, 150);

    setTimeout(() => {
        if (typeof window.applyCardHighlights === 'function') window.applyCardHighlights();
    }, 60);

    if (typeof window.calculateLocalPerformance === 'function') window.calculateLocalPerformance(window.currentSelectedId);
};

// ============================================================================
// [10] TiDB 보상플랜 동적 로드 및 하단 수당 시뮬레이터 메인 연산 엔진
// ============================================================================
window.fetchTreeData = async function(isReRender = false) {
    if (!window.API_BASE) return;
    try {
        try {
            const salesRes = await fetch(`${window.API_BASE}/api/sales`);
            if (salesRes.ok) {
                const salesRows = await salesRes.json();
                if (Array.isArray(salesRows)) {
                    window.integrated_sales_history = salesRows;
                }
            }
        } catch (sErr) {}

        const res = await fetch(`${window.API_BASE}/api/tree`);
        if (!res.ok) throw new Error(`서버 응답 상태: ${res.status}`);
        const data = await res.json();
        if (data && data.tree) {
            window.treeData = data.tree;
            window.flatMembersData = data.flatMembers || window.getFlatMembers();
            Object.values(window.flatMembersData).forEach(m => {
                m.joinDate = m.joinDate || m.join_date || m.date1 || '';
                m.recId = m.recId || m.recommender_id || '';
                m.recName = m.recName || m.recommender_name || '';
                m.rank = m.rank || m.rank_name || 'GUEST';
                m.type = m.type || m.member_type || '사업자';
            });
            if (typeof window.renderTree === 'function') window.renderTree(isReRender);
        }
    } catch (error) {}
};

window.getPeriodInfoFromDate = function(dateStr) {
    const clean = typeof window.cleanDateStr === 'function' ? window.cleanDateStr(dateStr) : String(dateStr || '').trim().slice(0, 10);
    if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;

    const [yyyy, mm, dd] = clean.split('-');
    const dayNum = parseInt(dd, 10);
    const isFirstHalf = dayNum <= 15;
    const halfTag = isFirstHalf ? '전' : '후';

    const periodLabel = `${mm}-${halfTag}`;
    const sortOrderKey = `${yyyy}-${mm}-${isFirstHalf ? '1' : '2'}`;
    const backendKey = `${yyyy}-${mm}-${halfTag}`;

    const lastDay = new Date(parseInt(yyyy, 10), parseInt(mm, 10), 0).getDate();
    const startDate = isFirstHalf ? `${yyyy}-${mm}-01` : `${yyyy}-${mm}-16`;
    const endDate = isFirstHalf ? `${yyyy}-${mm}-15` : `${yyyy}-${mm}-${String(lastDay).padStart(2, '0')}`;

    return { yyyy, mm, halfTag, periodLabel, sortOrderKey, backendKey, startDate, endDate };
};

window.getSublinePartnerSets = function(rootNode) {
    const setA = new Set();
    const setB = new Set();
    if (!rootNode || !rootNode.id) return { setA, setB };

    const rootNorm = String(rootNode.id).trim().toLowerCase().replace(/^v[kj]-?/, '');

    function collectSubNodes(curr, targetSet, visited) {
        if (!curr) return;
        const obj = (typeof curr === 'object') ? curr : (typeof window.findMemberNode === 'function' ? window.findMemberNode(curr) : null);
        if (!obj || !obj.id) return;

        const norm = String(obj.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (norm === rootNorm || visited.has(norm)) return;
        visited.add(norm);
        targetSet.add(norm);

        if (obj.left) collectSubNodes(obj.left, targetSet, visited);
        if (obj.right) collectSubNodes(obj.right, targetSet, visited);
    }

    if (rootNode.left) collectSubNodes(rootNode.left, setA, new Set());
    if (rootNode.right) collectSubNodes(rootNode.right, setB, new Set());

    return { setA, setB };
};

window.extractDirectRateFromPolicyObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const candidateKeys = ['direct_bonus_rate', 'recommend_bonus_rate', 'recommender_bonus_rate', 'rec_bonus_rate', 'direct_rate', 'recommend_rate', 'rec_rate', 'referral_bonus_rate', 'referral_rate', 'direct_pct', 'rec_pct'];
    for (const k of candidateKeys) {
        if (policyObj[k] !== undefined && policyObj[k] !== null && policyObj[k] !== '') {
            let v = Number(policyObj[k]);
            if (!isNaN(v)) return v > 1 ? (v / 100) : v;
        }
    }
    return null;
};

window.extractTeamRateFromPolicyObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const candidateKeys = ['team_bonus_rate', 'sponsor_bonus_rate', 'support_bonus_rate', 'binary_bonus_rate', 'spon_bonus_rate', 'team_rate', 'sponsor_rate', 'support_rate', 'binary_rate', 'spon_rate', 'matching_cv_rate', 'small_leg_rate', 'team_pct', 'sponsor_pct'];
    for (const k of candidateKeys) {
        if (policyObj[k] !== undefined && policyObj[k] !== null && policyObj[k] !== '') {
            let v = Number(policyObj[k]);
            if (!isNaN(v)) return v > 1 ? (v / 100) : v;
        }
    }
    return null;
};

window.extractTeamCapFromPolicyObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const candidateKeys = ['team_bonus_cap', 'sponsor_bonus_cap', 'support_bonus_cap', 'binary_bonus_cap', 'max_team_bonus', 'max_sponsor_bonus', 'team_cap', 'sponsor_cap', 'bonus_cap', 'limit_amount', 'max_bonus_amount', 'max_payout', 'period_cap', 'cap_amount'];
    for (const k of candidateKeys) {
        if (policyObj[k] !== undefined && policyObj[k] !== null && policyObj[k] !== '') {
            let v = Number(policyObj[k]);
            if (!isNaN(v) && v > 0) return v;
        }
    }
    return null;
};

window.extractMatchingRatesFromPolicyObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const genRates = {};
    const toRate = (val) => {
        if (val === undefined || val === null || val === '') return null;
        let num = Number(val);
        if (isNaN(num) || num <= 0) return 0;
        return num > 1 ? (num / 100) : num;
    };

    const nestedCandidates = ['matching_policy', 'matching_rates', 'matching_bonus_rates', 'matching_bonus', 'matching', 'generations', 'gen_rates'];
    for (const key of nestedCandidates) {
        const sub = policyObj[key];
        if (Array.isArray(sub)) {
            sub.forEach((v, idx) => {
                if (v && typeof v === 'object') {
                    const g = Number(v.generation || v.gen || v.level || (idx + 1));
                    const r = toRate(v.rate ?? v.bonus_rate ?? v.matching_rate ?? v.pct ?? v.value);
                    if (g >= 1 && r !== null && r > 0) genRates[g] = r;
                } else {
                    const r = toRate(v);
                    if (r !== null && r > 0) genRates[idx + 1] = r;
                }
            });
        } else if (sub && typeof sub === 'object') {
            Object.entries(sub).forEach(([k, v]) => {
                const lk = k.toLowerCase();
                if (lk.includes('id') || lk.includes('rank') || lk.includes('cap') || lk.includes('limit')) return;
                const m = String(k).match(/(\d+)/);
                const g = m ? parseInt(m[1], 10) : NaN;
                const r = toRate(v);
                if (!isNaN(g) && g >= 1 && g <= 10 && r !== null && r > 0) genRates[g] = r;
            });
        }
    }

    for (let g = 1; g <= 10; g++) {
        const explicitKeys = [`matching_gen${g}_rate`, `matching_gen_${g}_rate`, `matching_gen${g}`, `matching_gen_${g}`, `match_gen${g}_rate`, `match_gen_${g}_rate`, `match_gen${g}`, `match_gen_${g}`, `matching_rate_${g}`, `matching_rate${g}`, `match_rate_${g}`, `match_rate${g}`, `gen${g}_matching_rate`, `gen_${g}_matching_rate`, `gen${g}_match_rate`, `gen${g}_rate`, `gen_${g}_rate`, `generation_${g}_rate`, `generation${g}_rate`, `matching_${g}`, `match_${g}`, `gen${g}`];
        for (const k of explicitKeys) {
            if (policyObj[k] !== undefined && policyObj[k] !== null && policyObj[k] !== '') {
                const r = toRate(policyObj[k]);
                if (r !== null && r > 0) { genRates[g] = r; break; }
            }
        }
    }
    return Object.keys(genRates).length > 0 ? genRates : null;
};

window.extractMaintenancePolicyFromObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const targetObj = (policyObj.maintenance_policy && typeof policyObj.maintenance_policy === 'object') ? policyObj.maintenance_policy : policyObj;
    let amount = null, reqSmallCv = 0, reqSmallPv = 0;

    const amountKeys = ['maintenance_bonus_amount', 'maintenance_bonus', 'dignity_bonus', 'level_bonus', 'bonus_amount', 'maintenance_amount', 'dignity_amount', 'payout_amount', 'pay_amount', 'fixed_bonus', 'fixed_amount', 'amount', 'bonus', 'reward_amount', 'allowance'];
    for (const k of amountKeys) {
        if (targetObj[k] !== undefined && targetObj[k] !== null && targetObj[k] !== '') {
            const v = Number(String(targetObj[k]).replace(/,/g, ''));
            if (!isNaN(v) && v > 0) { amount = v; break; }
        }
    }

    for (const [k, val] of Object.entries(targetObj)) {
        const lk = k.toLowerCase();
        if (lk.includes('id') || lk.includes('rank') || lk.includes('level')) continue;
        if (lk.includes('min') || lk.includes('req') || lk.includes('cond') || lk.includes('qualify') || lk.includes('target') || lk.includes('cv') || lk.includes('pv')) {
            const v = Number(String(val).replace(/,/g, ''));
            if (!isNaN(v) && v > 0) {
                if (lk.includes('pv')) reqSmallPv = v;
                else if (lk.includes('cv') || v !== amount) reqSmallCv = v;
            }
        }
    }

    if (amount === null || amount <= 0) return null;
    return { amount, reqSmallCv, reqSmallPv, rawPolicy: targetObj };
};

window.extractCarMaintenancePolicyFromObj = function(policyObj) {
    if (!policyObj || typeof policyObj !== 'object') return null;
    const targetObj = (policyObj.car_maintenance_policy && typeof policyObj.car_maintenance_policy === 'object') ? policyObj.car_maintenance_policy : policyObj;
    let amount = null, reqSmallCvPerPeriod = 0;

    const amountKeys = ['car_maintenance_bonus_amount', 'car_bonus_amount', 'car_maintenance_amount', 'car_bonus', 'bonus_amount', 'payout_amount', 'amount'];
    for (const k of amountKeys) {
        if (targetObj[k] !== undefined && targetObj[k] !== null && targetObj[k] !== '') {
            const v = Number(String(targetObj[k]).replace(/,/g, ''));
            if (!isNaN(v) && v > 0) { amount = v; break; }
        }
    }

    const cvKeys = ['required_minor_leg_cv_per_period', 'required_minor_leg_cv', 'min_minor_leg_cv', 'required_small_cv', 'min_small_cv', 'required_cv', 'min_cv'];
    for (const k of cvKeys) {
        if (targetObj[k] !== undefined && targetObj[k] !== null && targetObj[k] !== '') {
            const v = Number(String(targetObj[k]).replace(/,/g, ''));
            if (!isNaN(v) && v >= 0) { reqSmallCvPerPeriod = v; break; }
        }
    }

    if (amount === null || amount <= 0) return null;
    return { amount, reqSmallCvPerPeriod, payoutSchedule: targetObj.payout_schedule || '', description: targetObj.description || '', rawPolicy: targetObj };
};

window.loadDbCompensationRates = async function(forceReload = false) {
    if (window.dbRankRatesLoaded && !forceReload) return;
    if (!window.API_BASE) return;

    try {
        const res = await fetch(`${window.API_BASE}/api/rules`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();

        const compRules = json.compRules || {};
        const ranks = Array.isArray(compRules.ranks) ? compRules.ranks : (Array.isArray(json.data) ? json.data : []);
        const bonusPolicies = compRules.bonus_policies || {};
        const matchingPolicies = compRules.matching_policies || compRules.matching_bonus_policies || json.matchingPolicies || {};
        const maintenancePolicies = compRules.maintenance_policies || compRules.rank_maintenance_bonus_policies || {};
        const carMaintenancePolicies = compRules.car_maintenance_policies || compRules.rank_car_maintenance_bonus_policies || {};
        const fastpowerPolicies = Array.isArray(compRules.fastpower_policies) ? compRules.fastpower_policies : [];
        const policiesByRankName = json.policiesByRankName || compRules.policiesByRankName || {};

        window.dbCompRulesRaw = compRules;
        window.dbRanksSorted = [];
        window.dbRankByIdMap = {};
        window.dbRankByNameMap = {};
        window.dbRankDirectRates = {};
        window.dbRankTeamRates = {};
        window.dbRankTeamCaps = {};
        window.dbRankMatchingRates = {};
        window.dbRankMaintenancePolicies = {};
        window.dbRankCarMaintenancePolicies = {};
        window.dbFastPowerPolicies = [];
        window.dbRankPoliciesMap = {};

        const sortedRanks = [...ranks].sort((a, b) => Number(a.rank_level ?? a.rank_id ?? 0) - Number(b.rank_level ?? b.rank_id ?? 0));
        sortedRanks.forEach(r => {
            const rId = Number(r.rank_id ?? r.id ?? r.rank_level ?? 0);
            const rLevel = Number(r.rank_level ?? rId);
            const rName = String(r.rank_name || r.name || r.rank_code || '').trim().toUpperCase();
            if (!rName) return;

            const normalizedRankObj = {
                ...r, rank_id: rId, rank_level: rLevel, rank_name: rName,
                period_type: String(r.period_type || 'NONE').trim().toUpperCase(),
                personal_pv_min: Number(r.personal_pv_min ?? 0),
                minor_leg_pv: Number(r.minor_leg_pv ?? 0),
                required_partner_rank_id: r.required_partner_rank_id !== null && r.required_partner_rank_id !== undefined && r.required_partner_rank_id !== '' ? Number(r.required_partner_rank_id) : null,
                is_direct_sponsor: Number(r.is_direct_sponsor ?? 0),
                maintenance_rank_id: r.maintenance_rank_id !== null && r.maintenance_rank_id !== undefined && r.maintenance_rank_id !== '' ? Number(r.maintenance_rank_id) : null
            };

            window.dbRanksSorted.push(normalizedRankObj);
            window.dbRankByIdMap[rId] = normalizedRankObj;
            window.dbRankByNameMap[rName] = normalizedRankObj;
        });

        window.dbFastPowerPolicies = [...fastpowerPolicies]
            .sort((a, b) => Number(a.step_level || 0) - Number(b.step_level || 0))
            .map(fp => {
                const rawPartialRate = Number(fp.partial_payout_rate ?? 0);
                return {
                    ...fp,
                    step_level: Number(fp.step_level || 0),
                    leg_position: String(fp.leg_position || '').trim().toUpperCase(),
                    my_direct_sponsor_count: Number(fp.my_direct_sponsor_count ?? 0),
                    partner_direct_sponsor_count: Number(fp.partner_direct_sponsor_count ?? 0),
                    required_partner_rank_id: fp.required_partner_rank_id !== null && fp.required_partner_rank_id !== undefined && fp.required_partner_rank_id !== '' ? Number(fp.required_partner_rank_id) : null,
                    period_condition: String(fp.period_condition || '').trim(),
                    reward_amount: Number(String(fp.reward_amount ?? 0).replace(/,/g, '')),
                    partial_payout_rate: rawPartialRate > 1 ? (rawPartialRate / 100) : rawPartialRate,
                    payout_schedule: String(fp.payout_schedule || '').trim(),
                    description: String(fp.description || '').trim()
                };
            });

        const registerRankPolicy = (rNameRaw, mergedObj) => {
            let rName = String(rNameRaw || '').trim().toUpperCase();
            if (window.dbRankByIdMap[rName]) rName = window.dbRankByIdMap[rName].rank_name;
            if (!rName || !mergedObj || typeof mergedObj !== 'object') return;

            window.dbRankPoliciesMap[rName] = { ...(window.dbRankPoliciesMap[rName] || {}), ...mergedObj };

            const dRate = window.extractDirectRateFromPolicyObj(mergedObj);
            if (dRate !== null) window.dbRankDirectRates[rName] = dRate;

            const tRate = window.extractTeamRateFromPolicyObj(mergedObj);
            if (tRate !== null) window.dbRankTeamRates[rName] = tRate;

            const tCap = window.extractTeamCapFromPolicyObj(mergedObj);
            if (tCap !== null) window.dbRankTeamCaps[rName] = tCap;

            const mRates = window.extractMatchingRatesFromPolicyObj(mergedObj);
            if (mRates !== null) window.dbRankMatchingRates[rName] = { ...(window.dbRankMatchingRates[rName] || {}), ...mRates };

            if (mergedObj.maintenance_policy) {
                const maintPol = window.extractMaintenancePolicyFromObj(mergedObj.maintenance_policy);
                if (maintPol !== null) window.dbRankMaintenancePolicies[rName] = maintPol;
            }
            if (mergedObj.car_maintenance_policy) {
                const carPol = window.extractCarMaintenancePolicyFromObj(mergedObj.car_maintenance_policy);
                if (carPol !== null) window.dbRankCarMaintenancePolicies[rName] = carPol;
            }
        };

        Object.entries(policiesByRankName).forEach(([rName, mergedObj]) => registerRankPolicy(rName, mergedObj));

        window.dbRanksSorted.forEach(r => {
            const rName = r.rank_name;
            const rId = r.rank_id;
            registerRankPolicy(rName, {
                ...r,
                ...(bonusPolicies[rId] || bonusPolicies[rName] || {}),
                matching_policy: matchingPolicies[rId] || matchingPolicies[rName] || null,
                maintenance_policy: maintenancePolicies[rId] || maintenancePolicies[rName] || null,
                car_maintenance_policy: carMaintenancePolicies[rId] || carMaintenancePolicies[rName] || null
            });
        });

        window.dbRankRatesLoaded = window.dbRanksSorted.length > 0;
    } catch (err) {
        console.error('❌ TiDB 보상플랜 요율 로드 실패:', err);
    }
};

window.getDbRankLevel = function(rankName) {
    if (!rankName) return 0;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankByNameMap && window.dbRankByNameMap[r]) ? Number(window.dbRankByNameMap[r].rank_level || 0) : 0;
};

window.getDbRankId = function(rankName) {
    if (!rankName) return 0;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankByNameMap && window.dbRankByNameMap[r]) ? Number(window.dbRankByNameMap[r].rank_id || 0) : 0;
};

window.getBaseBusinessRankName = function() {
    return 'GUEST';
};

window.getDirectBonusRate = function(rankName) {
    if (!rankName) return 0;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankDirectRates && typeof window.dbRankDirectRates[r] === 'number') ? window.dbRankDirectRates[r] : 0;
};

window.getTeamBonusRate = function(rankName) {
    if (!rankName) return 0;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankTeamRates && typeof window.dbRankTeamRates[r] === 'number') ? window.dbRankTeamRates[r] : 0;
};

window.getTeamBonusCap = function(rankName) {
    if (!rankName) return null;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankTeamCaps && typeof window.dbRankTeamCaps[r] === 'number' && window.dbRankTeamCaps[r] > 0) ? window.dbRankTeamCaps[r] : null;
};

window.getMatchingBonusRates = function(rankName) {
    if (!rankName) return {};
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankMatchingRates && window.dbRankMatchingRates[r]) ? window.dbRankMatchingRates[r] : {};
};

window.getMaintenanceBonusPolicy = function(rankName) {
    if (!rankName) return null;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankMaintenancePolicies && window.dbRankMaintenancePolicies[r]) ? window.dbRankMaintenancePolicies[r] : null;
};

window.getCarMaintenanceBonusPolicy = function(rankName) {
    if (!rankName) return null;
    const r = String(rankName).trim().toUpperCase();
    return (window.dbRankCarMaintenancePolicies && window.dbRankCarMaintenancePolicies[r]) ? window.dbRankCarMaintenancePolicies[r] : null;
};

window.getDirectRecommendedPartnersMap = function(targetMember) {
    const recMap = new Map();
    if (!targetMember || !targetMember.id) return recMap;

    const targetNorm = String(targetMember.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
    const targetName = String(targetMember.name || '').trim();
    const allMembers = typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : [];

    const rollupChk = document.getElementById('chk-rollup') || document.querySelector('#perfWidget input[type="checkbox"]');
    const isRollup = rollupChk ? rollupChk.checked : true;

    allMembers.forEach(m => {
        if (!m || !m.id) return;
        const mNorm = String(m.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (mNorm === targetNorm) return;

        const rId = m.recId || m.recommender_id || m.recommenderId || m.rec_id || '';
        const rNorm = String(rId).trim().toLowerCase().replace(/^v[kj]-?/, '');
        const rName = String(m.recName || m.recommender_name || m.recommenderName || m.rec_name || '').trim();

        if ((rNorm && rNorm === targetNorm) || (!rNorm && targetName && rName === targetName)) {
            recMap.set(mNorm, m);
            return;
        }

        if (isRollup && rNorm) {
            let currRecId = rId;
            const visited = new Set([mNorm]);
            while (currRecId) {
                const currNorm = String(currRecId).trim().toLowerCase().replace(/^v[kj]-?/, '');
                if (visited.has(currNorm)) break;
                visited.add(currNorm);

                const recNode = window.findMemberNode(currRecId);
                if (!recNode) break;

                const recRank = String(recNode.rank || recNode.rank_name || '').toUpperCase();
                const recRate = window.getDirectBonusRate(recRank);

                if (recRate <= 0) {
                    const nextRecId = recNode.recId || recNode.recommender_id || recNode.rec_id || '';
                    const nextNorm = String(nextRecId).trim().toLowerCase().replace(/^v[kj]-?/, '');
                    if (nextNorm === targetNorm) {
                        recMap.set(mNorm, m);
                        break;
                    }
                    currRecId = nextRecId;
                } else {
                    break;
                }
            }
        }
    });

    return recMap;
};

window.resolveHistoricalRank = function(memberObj, orderKey, rawSk, backendMembersMap, accAPV, accBPV, recent4APV, recent4BPV, legQualifyInfo) {
    if (!memberObj) return 'GUEST';
    const currentRank = String(memberObj.rank || memberObj.rank_name || 'GUEST').trim().toUpperCase();
    if (currentRank === 'GUEST' || currentRank === 'MEMBER') return currentRank;

    const totalMinorLegPV = Math.min(accAPV || 0, accBPV || 0);
    const r4A = (recent4APV !== undefined && recent4APV !== null) ? recent4APV : (accAPV || 0);
    const r4B = (recent4BPV !== undefined && recent4BPV !== null) ? recent4BPV : (accBPV || 0);
    const recent4MinorLegPV = Math.min(r4A, r4B);

    let achievedRank = currentRank;
    const dbRanks = Array.isArray(window.dbRanksSorted) ? window.dbRanksSorted : [];

    for (const rRow of dbRanks) {
        const reqMinorPv = Number(rRow.minor_leg_pv || 0);
        if (reqMinorPv <= 0) continue;

        const periodType = String(rRow.period_type || 'NONE').trim().toUpperCase();
        const compareMinorPV = (periodType === 'RECENT_4') ? recent4MinorLegPV : totalMinorLegPV;

        if (compareMinorPV < reqMinorPv) continue;

        const reqPartnerRankId = rRow.required_partner_rank_id;
        const isDirectSponsor = Number(rRow.is_direct_sponsor || 0) === 1;

        if (reqPartnerRankId !== null && reqPartnerRankId > 0 && legQualifyInfo) {
            if (isDirectSponsor) {
                if (legQualifyInfo.maxDirectRankIdA < reqPartnerRankId || legQualifyInfo.maxDirectRankIdB < reqPartnerRankId) continue;
            } else {
                if (legQualifyInfo.maxSubRankIdA < reqPartnerRankId || legQualifyInfo.maxSubRankIdB < reqPartnerRankId) continue;
            }
        }
        achievedRank = rRow.rank_name;
    }

    const curLevel = window.getDbRankLevel(currentRank);
    const achLevel = window.getDbRankLevel(achievedRank);
    if (curLevel > 0 && achLevel > curLevel) return currentRank;
    return achievedRank;
};

window.getAllCombinedMembersList = function(backendMembersMap) {
    const combinedMap = new Map();
    const localList = typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : [];

    localList.forEach(m => {
        if (!m || !m.id) return;
        const norm = String(m.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        combinedMap.set(norm, m);
    });

    if (backendMembersMap && typeof backendMembersMap === 'object') {
        Object.values(backendMembersMap).forEach(bm => {
            if (!bm || !(bm.id || bm.member_id)) return;
            const bid = bm.id || bm.member_id;
            const norm = String(bid).trim().toLowerCase().replace(/^v[kj]-?/, '');
            if (!combinedMap.has(norm)) {
                const foundNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(bid) : null;
                combinedMap.set(norm, foundNode || { ...bm, id: bid });
            }
        });
    }
    return Array.from(combinedMap.values());
};

window.getLegPartnerQualificationInfo = function(treeNode, setA, setB, directRecNormSet, orderKey, teamBonusMap) {
    let maxDirectRankIdA = 0, maxDirectRankIdB = 0;
    let maxSubRankIdA = 0, maxSubRankIdB = 0;
    const baseRankId = window.getDbRankId('GUEST');

    const getPartnerRankIdAtPeriod = (subNorm) => {
        const pMap = teamBonusMap ? teamBonusMap.get(subNorm) : null;
        if (pMap && pMap[orderKey] && pMap[orderKey].historicalRank) {
            return window.getDbRankId(pMap[orderKey].historicalRank);
        }
        const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(subNorm) : null;
        if (mNode && mNode.rank) return window.getDbRankId(mNode.rank);
        return baseRankId;
    };

    setA.forEach(subNorm => {
        const rId = getPartnerRankIdAtPeriod(subNorm);
        if (rId > maxSubRankIdA) maxSubRankIdA = rId;
        if (directRecNormSet.has(subNorm) && rId > maxDirectRankIdA) maxDirectRankIdA = rId;
    });

    setB.forEach(subNorm => {
        const rId = getPartnerRankIdAtPeriod(subNorm);
        if (rId > maxSubRankIdB) maxSubRankIdB = rId;
        if (directRecNormSet.has(subNorm) && rId > maxDirectRankIdB) maxDirectRankIdB = rId;
    });

    return { maxDirectRankIdA, maxDirectRankIdB, maxSubRankIdA, maxSubRankIdB };
};

window.computeAllMembersTeamBonusByPeriod = function(allSales, backendMembersMap) {
    const allMembers = window.getAllCombinedMembersList(backendMembersMap);
    const salesByMember = new Map();

    allSales.forEach(s => {
        if (!s) return;
        const midNorm = String(s.member_id || s.memberId || '').trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (!midNorm) return;
        const rawDate = s.transaction_date || s.sales_date || s.buy_date || s.date || '';
        const pInfo = window.getPeriodInfoFromDate(rawDate);
        if (!pInfo) return;
        const cvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv || s.sales_cv) : Number(s.cv || s.sales_cv || 0);
        const pvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv || s.sales_pv) : Number(s.pv || s.sales_pv || 0);
        if (cvVal <= 0 && pvVal <= 0) return;

        if (!salesByMember.has(midNorm)) salesByMember.set(midNorm, []);
        salesByMember.get(midNorm).push({ pInfo, cv: cvVal, pv: pvVal });
    });

    const allGlobalPeriodKeys = new Set();
    salesByMember.forEach(list => list.forEach(({ pInfo }) => allGlobalPeriodKeys.add(pInfo.sortOrderKey)));
    const sortedGlobalKeys = Array.from(allGlobalPeriodKeys).sort((a, b) => a.localeCompare(b));

    const teamBonusMap = new Map();
    const membersBottomUp = [...allMembers].sort((a, b) => Number(b.generation || 0) - Number(a.generation || 0));

    membersBottomUp.forEach(m => {
        if (!m || !m.id) return;
        const mNorm = String(m.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        const treeNode = (typeof window.findMemberNode === 'function' ? window.findMemberNode(m.id) : null) || m;
        const { setA, setB } = window.getSublinePartnerSets(treeNode);
        const directRecMap = window.getDirectRecommendedPartnersMap(treeNode);
        const directRecNormSet = new Set(directRecMap.keys());

        const mPeriodBuckets = {};

        setA.forEach(subNorm => {
            const list = salesByMember.get(subNorm);
            if (!list) return;
            list.forEach(({ pInfo, cv, pv }) => {
                if (!mPeriodBuckets[pInfo.sortOrderKey]) {
                    mPeriodBuckets[pInfo.sortOrderKey] = { sortOrderKey: pInfo.sortOrderKey, backendKey: pInfo.backendKey, periodLabel: pInfo.periodLabel, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0 };
                }
                mPeriodBuckets[pInfo.sortOrderKey].a_cv += cv;
                mPeriodBuckets[pInfo.sortOrderKey].a_pv += pv;
            });
        });

        setB.forEach(subNorm => {
            const list = salesByMember.get(subNorm);
            if (!list) return;
            list.forEach(({ pInfo, cv, pv }) => {
                if (!mPeriodBuckets[pInfo.sortOrderKey]) {
                    mPeriodBuckets[pInfo.sortOrderKey] = { sortOrderKey: pInfo.sortOrderKey, backendKey: pInfo.backendKey, periodLabel: pInfo.periodLabel, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0 };
                }
                mPeriodBuckets[pInfo.sortOrderKey].b_cv += cv;
                mPeriodBuckets[pInfo.sortOrderKey].b_pv += pv;
            });
        });

        let prevA = 0, prevB = 0, accAPV = 0, accBPV = 0;
        let highestRankAchieved = String(m.rank || m.rank_name || 'GUEST').trim().toUpperCase();
        const recent4Window = [];
        const memberPeriodResult = {};

        sortedGlobalKeys.forEach(k => {
            const [yyyy, mm, halfNum] = k.split('-');
            const defaultBackendKey = `${yyyy}-${mm}-${halfNum === '1' ? '전' : '후'}`;
            const hasActivityInPeriod = Boolean(mPeriodBuckets[k]);
            const b = mPeriodBuckets[k] || { sortOrderKey: k, backendKey: defaultBackendKey, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0 };

            accAPV += b.a_pv;
            accBPV += b.b_pv;

            if (hasActivityInPeriod || recent4Window.length > 0) {
                recent4Window.push({ a_pv: b.a_pv || 0, b_pv: b.b_pv || 0 });
                if (recent4Window.length > 4) recent4Window.shift();
            }

            const recent4APV = recent4Window.reduce((sum, item) => sum + item.a_pv, 0);
            const recent4BPV = recent4Window.reduce((sum, item) => sum + item.b_pv, 0);
            const legQualifyInfo = window.getLegPartnerQualificationInfo(treeNode, setA, setB, directRecNormSet, k, teamBonusMap);

            const evaluatedRank = window.resolveHistoricalRank(treeNode, k, b.backendKey || defaultBackendKey, backendMembersMap, accAPV, accBPV, recent4APV, recent4BPV, legQualifyInfo);
            if (window.getDbRankLevel(evaluatedRank) > window.getDbRankLevel(highestRankAchieved)) {
                highestRankAchieved = evaluatedRank;
            }
            const histRank = highestRankAchieved;

            const tRate = window.getTeamBonusRate(histRank);
            const tCap = window.getTeamBonusCap(histRank);

            const sumA = prevA + b.a_cv;
            const sumB = prevB + b.b_cv;
            const deduct = Math.min(sumA, sumB);
            prevA = sumA - deduct;
            prevB = sumB - deduct;

            let tb = 0;
            if (deduct > 0 && tRate > 0) {
                tb = Math.floor(deduct * tRate);
                if (tCap !== null && tb > tCap) tb = tCap;
            }

            memberPeriodResult[k] = {
                teamBonus: tb, matchedCV: deduct, accAPV, accBPV, recent4APV, recent4BPV, historicalRank: histRank
            };
        });

        teamBonusMap.set(mNorm, memberPeriodResult);
    });

    return teamBonusMap;
};

window.buildRecommenderChildrenMap = function(allMembers, backendMembersMap) {
    const recChildrenMap = new Map();
    const memberByNormId = new Map();
    const membersByName = new Map();

    allMembers.forEach(m => {
        if (!m || !m.id) return;
        const mNorm = String(m.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        memberByNormId.set(mNorm, m);

        const mName = String(m.name || '').trim();
        if (mName) {
            if (!membersByName.has(mName)) membersByName.set(mName, []);
            membersByName.get(mName).push(m);
        }
    });

    allMembers.forEach(m => {
        if (!m || !m.id) return;
        const mNorm = String(m.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
        const rawRecId = m.recId || m.recommender_id || m.recommenderId || m.rec_id || '';
        const rawRecName = String(m.recName || m.recommender_name || m.recommenderName || m.rec_name || '').trim();

        let rNorm = String(rawRecId).trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (!rNorm || !memberByNormId.has(rNorm)) {
            rNorm = '';
            if (rawRecName && rawRecName !== '-') {
                const candidates = membersByName.get(rawRecName) || [];
                if (candidates.length >= 1) {
                    rNorm = String(candidates[0].id).trim().toLowerCase().replace(/^v[kj]-?/, '');
                }
            }
        }

        if (!rNorm || rNorm === mNorm) return;
        if (!recChildrenMap.has(rNorm)) recChildrenMap.set(rNorm, []);
        const list = recChildrenMap.get(rNorm);
        if (!list.some(existing => String(existing.id).trim().toLowerCase().replace(/^v[kj]-?/, '') === mNorm)) {
            list.push(m);
        }
    });

    return { recChildrenMap, memberByNormId };
};

window.calculateMatchingBonusForTarget = function(targetMember, periodMap, allMembersTeamBonusMap, isRollup, backendMembersMap) {
    if (!targetMember || !targetMember.id) return;
    const allMembers = window.getAllCombinedMembersList(backendMembersMap);
    const { recChildrenMap } = window.buildRecommenderChildrenMap(allMembers, backendMembersMap);
    const rootNorm = String(targetMember.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
    const ROLLUP_MIN_TEAM_BONUS = 30000;

    const allRelevantPeriodKeys = new Set(Object.keys(periodMap));
    const directFirstGenChildren = recChildrenMap.get(rootNorm) || [];
    const firstGenSlotCount = Math.max(2, directFirstGenChildren.length);

    allRelevantPeriodKeys.forEach(orderKey => {
        const pRow = periodMap[orderKey];
        const targetTeamObj = allMembersTeamBonusMap.get(rootNorm);
        const targetHistRank = (pRow && pRow.historicalRank) ? pRow.historicalRank : ((targetTeamObj && targetTeamObj[orderKey] && targetTeamObj[orderKey].historicalRank) ? targetTeamObj[orderKey].historicalRank : 'GUEST');

        const myMatchRates = window.getMatchingBonusRates(targetHistRank);
        const maxGen = Math.max(0, ...Object.keys(myMatchRates).map(Number));
        if (maxGen === 0) {
            if (pRow) { pRow.matchingBonus = 0; pRow.matchingDetails = []; pRow.appliedMatchRank = targetHistRank; }
            return;
        }

        const rawCandidates = [];
        const traverseRecTree = (parentNorm, currentEffectiveGen, rawDepth, visited) => {
            const children = recChildrenMap.get(parentNorm) || [];
            children.forEach(child => {
                const cNorm = String(child.id).trim().toLowerCase().replace(/^v[kj]-?/, '');
                if (visited.has(cNorm)) return;
                visited.add(cNorm);

                const pTeamObj = allMembersTeamBonusMap.get(cNorm);
                const partnerPeriodData = pTeamObj ? pTeamObj[orderKey] : null;
                const partnerTeamBonus = partnerPeriodData ? (partnerPeriodData.teamBonus || 0) : 0;
                const partnerHistRank = partnerPeriodData ? partnerPeriodData.historicalRank : 'GUEST';

                const qualifiesForGeneration = isRollup ? (partnerTeamBonus >= ROLLUP_MIN_TEAM_BONUS) : (partnerTeamBonus > 0);
                if (qualifiesForGeneration) {
                    rawCandidates.push({ gen: currentEffectiveGen, rawGen: rawDepth, member_id: child.id, name: child.name || '-', rank: partnerHistRank, teamBonus: partnerTeamBonus });
                    traverseRecTree(cNorm, currentEffectiveGen + 1, rawDepth + 1, visited);
                } else {
                    traverseRecTree(cNorm, isRollup ? currentEffectiveGen : (currentEffectiveGen + 1), rawDepth + 1, visited);
                }
            });
        };

        traverseRecTree(rootNorm, 1, 1, new Set([rootNorm]));

        if (isRollup && rawCandidates.length > 0) {
            rawCandidates.sort((a, b) => (a.rawGen - b.rawGen) || (a.gen - b.gen));
            let gen1Occupied = rawCandidates.filter(c => c.gen === 1).length;
            rawCandidates.forEach(cand => {
                if (cand.gen > 1 && gen1Occupied < firstGenSlotCount) {
                    cand.gen = 1;
                    gen1Occupied++;
                }
            });
        }

        const matchingList = [];
        let periodMatchingSum = 0;
        rawCandidates.forEach(cand => {
            if (cand.gen > maxGen) return;
            const rate = myMatchRates[cand.gen] || 0;
            if (rate <= 0) return;
            const matchAmt = Math.floor(cand.teamBonus * rate);
            if (matchAmt <= 0) return;

            periodMatchingSum += matchAmt;
            matchingList.push({ gen: cand.gen, rawGen: cand.rawGen, genLabel: `${cand.gen}세대`, member_id: cand.member_id, name: cand.name, rank: cand.rank, teamBonus: cand.teamBonus, rate, matchingAmount: matchAmt });
        });

        if (pRow) {
            matchingList.sort((a, b) => (a.gen - b.gen) || (b.matchingAmount - a.matchingAmount));
            pRow.matchingBonus = periodMatchingSum;
            pRow.matchingDetails = matchingList;
            pRow.appliedMatchRank = targetHistRank;
        }
    });
};

window.calculateFastPowerBonusForTarget = function(targetMember, periodMap, allSales, backendMembersMap) {
    if (!targetMember || !targetMember.id) return;
    Object.values(periodMap).forEach(r => { r.fastPowerBonus = r.fastPowerBonus || 0; });
};

window.calculateLocalPerformance = async function(targetId) {
    const tbody = document.getElementById('perf-table-tbody');
    const nameEl = document.getElementById('perf-target-name');
    if (!tbody) return;

    const rollupChk = document.getElementById('chk-rollup') || document.querySelector('#perfWidget input[type="checkbox"]');
    if (rollupChk && !rollupChk.dataset.boundRollup) {
        rollupChk.dataset.boundRollup = 'true';
        rollupChk.addEventListener('change', () => window.calculateLocalPerformance(window.currentSelectedId));
    }
    const isRollup = rollupChk ? rollupChk.checked : true;

    let effectiveId = (targetId !== undefined && targetId !== null) ? targetId : window.currentSelectedId;
    let targetMember = effectiveId ? window.findMemberNode(effectiveId) : null;

    if (!targetMember) {
        if (nameEl) nameEl.innerText = '(선택 안됨)';
        tbody.innerHTML = `<tr><td colspan="18" style="padding:30px; text-align:center; color:#9ca3af;">선택된 회원이 없습니다. 계보도 카드를 클릭해 주세요.</td></tr>`;
        return;
    }

    let actualId = targetMember.id;
    const rootNorm = String(actualId).trim().toLowerCase().replace(/^v[kj]-?/, '');
    if (nameEl) nameEl.innerText = `(${targetMember.name || actualId} / ${actualId})`;

    if (typeof window.loadDbCompensationRates === 'function') {
        await window.loadDbCompensationRates();
    }
    const baseRankName = targetMember.rank || 'GUEST';

    let allSales = window.integrated_sales_history || [];
    if (window.API_BASE) {
        try {
            const sRes = await fetch(`${window.API_BASE}/api/sales`);
            if (sRes.ok) {
                const sRows = await sRes.json();
                if (Array.isArray(sRows)) {
                    window.allSalesData = sRows;
                    allSales = sRows;
                }
            }
        } catch (e) {}
    }

    const allMembersTeamBonusMap = typeof window.computeAllMembersTeamBonusByPeriod === 'function'
        ? window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData)
        : new Map();

    window.lastAllMembersTeamBonusMap = allMembersTeamBonusMap;
    const targetPeriodRankMap = allMembersTeamBonusMap.get(rootNorm) || {};

    const { setA, setB } = window.getSublinePartnerSets(targetMember);
    const directRecMap = window.getDirectRecommendedPartnersMap(targetMember);
    const directRecNormSet = new Set(directRecMap.keys());

    const periodMap = {};

    function ensurePeriodBucket(pInfo) {
        if (!pInfo || !pInfo.sortOrderKey) return null;
        if (!periodMap[pInfo.sortOrderKey]) {
            const myHistRank = (targetPeriodRankMap[pInfo.sortOrderKey] && targetPeriodRankMap[pInfo.sortOrderKey].historicalRank) ? targetPeriodRankMap[pInfo.sortOrderKey].historicalRank : baseRankName;
            periodMap[pInfo.sortOrderKey] = {
                sortOrderKey: pInfo.sortOrderKey, sortKey: pInfo.backendKey || pInfo.sortOrderKey,
                periodLabel: pInfo.periodLabel || pInfo.sortOrderKey, startDate: pInfo.startDate || '', endDate: pInfo.endDate || '',
                historicalRank: myHistRank, a_cv: 0, a_pv: 0, b_cv: 0, b_pv: 0, matchedCV: 0, balanceA: 0, balanceB: 0,
                directBonus: 0, appliedRecRate: window.getDirectBonusRate(myHistRank),
                teamBonus: 0, appliedTeamRate: window.getTeamBonusRate(myHistRank),
                matchingBonus: 0, levelBonus: 0, carBonus: 0, fastPowerBonus: 0,
                details: [], recDetails: [], matchingDetails: []
            };
        }
        return periodMap[pInfo.sortOrderKey];
    }

    allSales.forEach(s => {
        if (!s) return;
        const saleMidNorm = String(s.member_id || s.memberId || '').trim().toLowerCase().replace(/^v[kj]-?/, '');
        if (!saleMidNorm) return;

        const isLineA = setA.has(saleMidNorm);
        const isLineB = setB.has(saleMidNorm);
        const isDirectRec = directRecMap.has(saleMidNorm);
        if (!isLineA && !isLineB && !isDirectRec) return;

        const rawDate = s.transaction_date || s.sales_date || s.buy_date || s.date || '';
        const pInfo = window.getPeriodInfoFromDate(rawDate);
        if (!pInfo) return;

        const cvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv || s.sales_cv) : Number(s.cv || s.sales_cv || 0);
        const pvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv || s.sales_pv) : Number(s.pv || s.sales_pv || 0);
        if (cvVal === 0 && pvVal === 0) return;

        const bucket = ensurePeriodBucket(pInfo);
        const salePartnerPeriodMap = allMembersTeamBonusMap.get(saleMidNorm);
        const salePartnerHistRank = (salePartnerPeriodMap && salePartnerPeriodMap[pInfo.sortOrderKey]) ? salePartnerPeriodMap[pInfo.sortOrderKey].historicalRank : 'GUEST';

        if (isLineA) {
            bucket.a_cv += cvVal; bucket.a_pv += pvVal;
            bucket.details.push({ line: 'A라인', member_id: s.member_id, rank: salePartnerHistRank, cv: cvVal, pv: pvVal, date: window.cleanDateStr(rawDate) });
        } else if (isLineB) {
            bucket.b_cv += cvVal; bucket.b_pv += pvVal;
            bucket.details.push({ line: 'B라인', member_id: s.member_id, rank: salePartnerHistRank, cv: cvVal, pv: pvVal, date: window.cleanDateStr(rawDate) });
        }

        if (isDirectRec && cvVal > 0) {
            const recPartner = directRecMap.get(saleMidNorm);
            const recRate = bucket.appliedRecRate;
            const bonusAmt = Math.floor(cvVal * recRate);
            bucket.directBonus += bonusAmt;
            bucket.recDetails.push({ date: window.cleanDateStr(rawDate), member_id: recPartner ? recPartner.id : s.member_id, name: recPartner ? recPartner.name : '-', rank: salePartnerHistRank, cv: cvVal, rate: recRate, bonus: bonusAmt });
        }
    });

    const chronologicalRows = Object.values(periodMap).sort((a, b) => a.sortOrderKey.localeCompare(b.sortOrderKey));
    if (chronologicalRows.length === 0) {
        window.perfData = [];
        tbody.innerHTML = `<tr><td colspan="18" style="padding:30px; text-align:center; color:#9ca3af;">산하 파트너 매출 및 수당 내역이 없습니다. (본인 매출 제외)</td></tr>`;
        return;
    }

    let prevAccACV = 0, prevAccBCV = 0, totalAccAPV = 0, totalAccBPV = 0;
    let runningHighestRank = String(targetMember.rank || 'GUEST').trim().toUpperCase();
    const recent4Window = [];

    chronologicalRows.forEach(row => {
        totalAccAPV += (row.a_pv || 0);
        totalAccBPV += (row.b_pv || 0);
        row.accAPV = totalAccAPV;
        row.accBPV = totalAccBPV;

        recent4Window.push({ a_pv: row.a_pv || 0, b_pv: row.b_pv || 0 });
        if (recent4Window.length > 4) recent4Window.shift();
        const recent4APV = recent4Window.reduce((s, x) => s + x.a_pv, 0);
        const recent4BPV = recent4Window.reduce((s, x) => s + x.b_pv, 0);
        row.recent4APV = recent4APV;
        row.recent4BPV = recent4BPV;
        row.recent4MinorPV = Math.min(recent4APV, recent4BPV);

        const legQualifyInfo = window.getLegPartnerQualificationInfo(targetMember, setA, setB, directRecNormSet, row.sortOrderKey, allMembersTeamBonusMap);
        const evalRank = window.resolveHistoricalRank(targetMember, row.sortOrderKey, row.sortKey, window.flatMembersData, totalAccAPV, totalAccBPV, recent4APV, recent4BPV, legQualifyInfo);
        if (window.getDbRankLevel(evalRank) > window.getDbRankLevel(runningHighestRank)) runningHighestRank = evalRank;
        row.historicalRank = runningHighestRank;

        const rowTeamRate = window.getTeamBonusRate(row.historicalRank);
        const rowTeamCap = window.getTeamBonusCap(row.historicalRank);

        row.prevCarryA = prevAccACV;
        row.prevCarryB = prevAccBCV;
        const compareAccACV = prevAccACV + (row.a_cv || 0);
        const compareAccBCV = prevAccBCV + (row.b_cv || 0);
        row.beforeDeductACV = compareAccACV;
        row.beforeDeductBCV = compareAccBCV;

        const deductCV = Math.min(compareAccACV, compareAccBCV);
        row.matchedCV = deductCV;

        const currentAccACV = compareAccACV - deductCV;
        const currentAccBCV = compareAccBCV - deductCV;
        row.displayAccACV = currentAccACV;
        row.displayAccBCV = currentAccBCV;
        row.balanceA = currentAccACV;
        row.balanceB = currentAccBCV;

        prevAccACV = currentAccACV;
        prevAccBCV = currentAccBCV;

        let calcTeamBonus = 0;
        if (deductCV > 0 && rowTeamRate > 0) {
            calcTeamBonus = Math.floor(deductCV * rowTeamRate);
            if (rowTeamCap !== null && calcTeamBonus > rowTeamCap) calcTeamBonus = rowTeamCap;
        }
        row.teamBonus = calcTeamBonus;
        row.appliedTeamRate = rowTeamRate;

        const maintPolicy = window.getMaintenanceBonusPolicy(row.historicalRank);
        if (maintPolicy && maintPolicy.amount > 0) {
            const reqCv = maintPolicy.reqSmallCv || 0;
            row.levelBonus = (deductCV >= reqCv) ? maintPolicy.amount : 0;
        } else {
            row.levelBonus = 0;
        }
    });

    window.calculateMatchingBonusForTarget(targetMember, periodMap, allMembersTeamBonusMap, isRollup, window.flatMembersData);

    window.perfData = [...chronologicalRows].reverse();
    tbody.innerHTML = '';

    const fmt = num => (num && num > 0) ? num.toLocaleString('ko-KR') : '-';
    const fmtB = (num, t, row) => (!num || num <= 0)
        ? (t === 'matchBonus' ? `<span onclick="window.openBonusDetailModal('${actualId}', '${row.periodLabel}', '${row.startDate}', '${row.endDate}', '${t}')" style="cursor:pointer; color:#6b7280; text-decoration:underline;">0</span>` : '<span style="color:#6b7280;">0</span>')
        : `<span onclick="window.openBonusDetailModal('${actualId}', '${row.periodLabel}', '${row.startDate}', '${row.endDate}', '${t}')" style="cursor:pointer; text-decoration:underline; color:#60a5fa;">${num.toLocaleString('ko-KR')}</span>`;
    const fmtBonusNum = num => (!num || num <= 0) ? '0' : num.toLocaleString('ko-KR');

    window.perfData.forEach(row => {
        const totalBonus = (row.directBonus || 0) + (row.teamBonus || 0) + (row.matchingBonus || 0) + (row.levelBonus || 0) + (row.carBonus || 0) + (row.fastPowerBonus || 0);
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid #374151';
        tr.innerHTML = `
            <td style="padding:8px; text-align:center; font-weight:bold; color:#60a5fa; border-right:1px solid #374151; background:#111827;">${row.periodLabel}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#fff; text-align:right;">${fmt(row.a_cv)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#d1d5db; text-align:right;">${fmt(row.displayAccACV)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#ef4444; text-align:right; border-right:1px solid #374151;">${fmt(row.matchedCV)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#10b981; text-align:right;">${fmt(row.a_pv)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#d1d5db; text-align:right; border-right:1px solid #374151;">${fmt(row.accAPV)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#fff; text-align:right;">${fmt(row.b_cv)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#d1d5db; text-align:right;">${fmt(row.displayAccBCV)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#ef4444; text-align:right; border-right:1px solid #374151;">${fmt(row.matchedCV)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#10b981; text-align:right;">${fmt(row.b_pv)}</td>
            <td style="padding:8px 6px; font-weight:bold; color:#d1d5db; text-align:right; border-right:1px solid #374151;">${fmt(row.accBPV)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.directBonus, 'recBonus', row)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.teamBonus, 'sponBonus', row)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.matchingBonus, 'matchBonus', row)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.levelBonus, 'dignityBonus', row)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.carBonus, 'carBonus', row)}</td>
            <td style="padding:8px 6px; font-weight:bold; text-align:right; border-right:1px solid #374151;">${fmtB(row.fastPowerBonus, 'fastPowerBonus', row)}</td>
            <td style="padding:8px 8px; font-weight:bold; color:#fbbf24; text-align:right;">${fmtBonusNum(totalBonus)}</td>
        `;
        tbody.appendChild(tr);
    });
};
// ============================================================================
// [11] 계보도 카드 우측 상단 [승급] / [품위유지] 배지 자동 렌더링 및 내비게이터/기간검색 팝업 제어
// ============================================================================
window.badgeThresholdRatio = typeof window.badgeThresholdRatio === 'number' ? window.badgeThresholdRatio : 0.8;
window.bizNavPopupWindow = null;
window.salesSearchPopupWindow = null;

window.getCurrentSelectedPeriodOrderKey = function() {
    const dateInputs = document.querySelectorAll('input[type="date"], input[placeholder*="YYYY"]');
    for (const inp of dateInputs) {
        if (inp && inp.value && /^\d{4}-\d{2}-\d{2}$/.test(inp.value.trim())) {
            const pInfo = window.getPeriodInfoFromDate(inp.value.trim());
            if (pInfo && pInfo.sortOrderKey) return pInfo.sortOrderKey;
        }
    }
    return null;
};

window.findBizNavigatorCheckbox = function() {
    const direct = document.querySelector('#chk-navigator, #chk-biz-nav, #chkBizNav, #toggle-navigator, #opt-navigator');
    if (direct && direct.type === 'checkbox') return direct;

    const allCheckboxes = document.querySelectorAll('input[type="checkbox"]');
    for (const chk of allCheckboxes) {
        if (chk.id === 'chk-rollup') continue;
        const rowEl = chk.closest('label, li, tr, .setting-item, .menu-item, .option-row, div') || chk.parentElement;
        const nearText = String((rowEl && rowEl.innerText) || '') + ' ' + String(chk.id || '');
        if (/네비게이터|내비게이터|navigator/i.test(nearText)) return chk;
    }
    return null;
};

window.findSalesSearchCheckbox = function() {
    const direct = document.querySelector('#chk-sales-search, #chkSalesSearch, #toggle-sales-search, #opt-sales-search, #chk-period-search');
    if (direct && direct.type === 'checkbox') return direct;

    const allCheckboxes = document.querySelectorAll('input[type="checkbox"]');
    for (const chk of allCheckboxes) {
        if (chk.id === 'chk-rollup') continue;
        const rowEl = chk.closest('label, li, tr, .setting-item, .menu-item, .option-row, div') || chk.parentElement;
        const nearText = String((rowEl && rowEl.innerText) || '') + ' ' + String(chk.id || '');
        if (/매출\s*기간\s*검색|기간\s*검색|매출\s*검색|sales\s*search/i.test(nearText)) return chk;
    }
    return null;
};

// [11-1] 매출 기간 검색 독립 팝업 상태 및 렌더러
window.salesPopupState = {
    unit: 'term',
    anchorDate: new Date(),
    startDate: '',
    endDate: '',
    lineFilter: 'ALL',
    rows: [],
    rowClickTimer: null
};

window.calculatePopupPeriodDates = function(anchor, unit) {
    let dt = (anchor instanceof Date && !isNaN(anchor.getTime())) ? new Date(anchor.getTime()) : new Date();
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const d = dt.getDate();
    const pad = n => String(n).padStart(2, '0');

    if (unit === 'term') {
        if (d <= 15) {
            return { start: `${y}-${pad(m + 1)}-01`, end: `${y}-${pad(m + 1)}-15` };
        } else {
            const lastDay = new Date(y, m + 1, 0).getDate();
            return { start: `${y}-${pad(m + 1)}-16`, end: `${y}-${pad(m + 1)}-${pad(lastDay)}` };
        }
    } else if (unit === 'month') {
        const lastDay = new Date(y, m + 1, 0).getDate();
        return { start: `${y}-${pad(m + 1)}-01`, end: `${y}-${pad(m + 1)}-${pad(lastDay)}` };
    } else if (unit === 'year') {
        return { start: `${y}-01-01`, end: `${y}-12-31` };
    }
    return { start: `${y}-${pad(m + 1)}-01`, end: `${y}-${pad(m + 1)}-15` };
};

window.navPopupPeriod = function(direction) {
    const st = window.salesPopupState;
    if (!(st.anchorDate instanceof Date) || isNaN(st.anchorDate.getTime())) st.anchorDate = new Date();

    let y = st.anchorDate.getFullYear();
    let m = st.anchorDate.getMonth();
    let d = st.anchorDate.getDate();

    if (st.unit === 'term') {
        if (direction < 0) {
            if (d > 15) d = 1;
            else { m -= 1; d = 16; }
        } else {
            if (d <= 15) d = 16;
            else { m += 1; d = 1; }
        }
    } else if (st.unit === 'month') {
        m += direction; d = 1;
    } else if (st.unit === 'year') {
        y += direction; m = 0; d = 1;
    }

    st.anchorDate = new Date(y, m, d);
    const dates = window.calculatePopupPeriodDates(st.anchorDate, st.unit);
    st.startDate = dates.start;
    st.endDate = dates.end;

    const popup = window.salesSearchPopupWindow;
    if (popup && !popup.closed && popup.document) {
        const sInp = popup.document.getElementById('pop-start-date');
        const eInp = popup.document.getElementById('pop-end-date');
        if (sInp) sInp.value = st.startDate;
        if (eInp) eInp.value = st.endDate;
    }
    window.renderSalesSearchPopupContent(false, true);
};

window.renderSalesSearchPopupContent = function(resetToAnchor = false, skipInputRead = false) {
    const popup = window.salesSearchPopupWindow;
    if (!popup || popup.closed || !popup.document) return;
    const pDoc = popup.document;

    const startInp = pDoc.getElementById('pop-start-date');
    const endInp = pDoc.getElementById('pop-end-date');
    const lineSel = pDoc.getElementById('pop-line-filter');
    const unitSel = pDoc.getElementById('pop-period-unit');
    const tbody = pDoc.getElementById('pop-sales-tbody');
    if (!tbody) return;

    const cleanFn = typeof window.cleanDateStr === 'function' ? window.cleanDateStr : (s => String(s || '').trim().substring(0, 10));
    const st = window.salesPopupState;

    if (unitSel && unitSel.value) st.unit = unitSel.value;

    if (resetToAnchor || !st.startDate || !st.endDate) {
        if (!(st.anchorDate instanceof Date) || isNaN(st.anchorDate.getTime())) st.anchorDate = new Date();
        const dates = window.calculatePopupPeriodDates(st.anchorDate, st.unit);
        st.startDate = dates.start;
        st.endDate = dates.end;
        if (startInp) startInp.value = dates.start;
        if (endInp) endInp.value = dates.end;
    } else if (!skipInputRead) {
        if (startInp && startInp.value) st.startDate = cleanFn(startInp.value);
        if (endInp && endInp.value) st.endDate = cleanFn(endInp.value);
    }

    if (lineSel && lineSel.value) st.lineFilter = lineSel.value;

    const startDate = st.startDate;
    const endDate = st.endDate;
    const lineFilter = st.lineFilter || 'ALL';

    const allSales = window.allSalesData || (typeof window.getAllSalesListFromDB === 'function' ? window.getAllSalesListFromDB() : (window.integrated_sales_history || []));

    let baseNode = window.currentSelectedId && typeof window.findMemberNode === 'function' ? window.findMemberNode(window.currentSelectedId) : null;
    if (!baseNode && window.treeData) baseNode = Array.isArray(window.treeData) ? window.treeData[0] : window.treeData;
    const baseNorm = (baseNode && baseNode.id) ? String(baseNode.id).trim().toLowerCase().replace(/^v[kj]-?/, '') : '';
    const cachedSets = (baseNode && typeof window.getSublinePartnerSets === 'function')
        ? window.getSublinePartnerSets(baseNode)
        : { setA: new Set(), setB: new Set() };

    let filtered = (allSales || []).filter(item => {
        if (!item) return false;
        let itemDate = cleanFn(item.transaction_date || item.date || item.buy_date || item.sales_date || '');
        if (!itemDate) return false;
        if (startDate && itemDate < startDate) return false;
        if (endDate && itemDate > endDate) return false;
        return true;
    });

    filtered.sort((a, b) => {
        let dA = cleanFn(a.transaction_date || a.date || '');
        let dB = cleanFn(b.transaction_date || b.date || '');
        return dB.localeCompare(dA);
    });

    const prevStateMap = {};
    if (Array.isArray(st.rows)) {
        st.rows.forEach(r => { if (r.rowKey && r.state !== 'none') prevStateMap[r.rowKey] = r.state; });
    }

    const mappedRows = [];
    filtered.forEach((s, idx) => {
        let cv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv || s.sales_cv) : Number(s.cv || s.sales_cv || 0);
        let pv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv || s.sales_pv) : Number(s.pv || s.sales_pv || 0);
        let mId = s.member_id || s.memberId || '-';
        let mNorm = String(mId).trim().toLowerCase().replace(/^v[kj]-?/, '');
        let mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(mId) : null;
        let mName = mNode ? (mNode.name || '-') : (s.name || '-');
        let dStr = cleanFn(s.transaction_date || s.date || s.buy_date || s.sales_date || '-');

        let lineLabel = '-';
        if (baseNorm && mNorm === baseNorm) lineLabel = '본인';
        else if (cachedSets.setA && cachedSets.setA.has(mNorm)) lineLabel = 'A라인';
        else if (cachedSets.setB && cachedSets.setB.has(mNorm)) lineLabel = 'B라인';
        else if (mNode) {
            const pos = String(mNode.position || '').trim().toUpperCase();
            if (pos === 'A' || pos === 'LEFT') lineLabel = 'A라인';
            else if (pos === 'B' || pos === 'RIGHT') lineLabel = 'B라인';
        }

        if (lineFilter !== 'ALL' && lineLabel !== lineFilter) return;

        let lineColor = '#9ca3af';
        if (lineLabel === 'A라인') lineColor = '#60a5fa';
        else if (lineLabel === 'B라인') lineColor = '#f59e0b';
        else if (lineLabel === '본인') lineColor = '#10b981';

        const rowKey = `${s.id || idx}_${mId}_${dStr}_${cv}_${pv}`;
        mappedRows.push({
            id: s.id, rowKey, dStr, mId, mName, lineLabel, lineColor, cv, pv,
            state: prevStateMap[rowKey] || 'none'
        });
    });

    st.rows = mappedRows;
    window.renderSalesPopupRowsAndTotals();
};

window.renderSalesPopupRowsAndTotals = function() {
    const popup = window.salesSearchPopupWindow;
    if (!popup || popup.closed || !popup.document) return;
    const pDoc = popup.document;

    const tbody = pDoc.getElementById('pop-sales-tbody');
    const summaryCountEl = pDoc.getElementById('pop-summary-count');
    const totalCvEl = pDoc.getElementById('pop-total-cv');
    const totalPvEl = pDoc.getElementById('pop-total-pv');
    if (!tbody) return;

    const rows = window.salesPopupState.rows || [];
    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding: 30px; text-align: center; color: #9ca3af;">해당 기간(${window.salesPopupState.startDate} ~ ${window.salesPopupState.endDate})에 조건과 일치하는 매출 내역이 없습니다.</td></tr>`;
        if (summaryCountEl) summaryCountEl.innerHTML = `검색 결과: <b style="color:#fff;">0건</b>`;
        if (totalCvEl) totalCvEl.innerText = '총 0 CV';
        if (totalPvEl) totalPvEl.innerText = '총 0 PV';
        return;
    }

    const selectedRows = rows.filter(r => r.state === 'selected');
    const excludedRows = rows.filter(r => r.state === 'excluded');
    const hasSelection = selectedRows.length > 0;
    const targetSumRows = hasSelection ? selectedRows : rows.filter(r => r.state !== 'excluded');

    let sumCv = 0, sumPv = 0;
    targetSumRows.forEach(r => { sumCv += r.cv; sumPv += r.pv; });

    let rowsHtml = '';
    rows.forEach((r, idx) => {
        const isSelected = r.state === 'selected';
        const isExcluded = r.state === 'excluded';
        let boxHtml = isSelected
            ? `<div class="pop-chk-box" data-idx="${idx}" style="width:16px; height:16px; margin:0 auto; border-radius:3px; background:#3b82f6; border:1px solid #60a5fa; color:#fff; font-size:11px; font-weight:bold; line-height:15px; text-align:center;">✓</div>`
            : (isExcluded
                ? `<div class="pop-chk-box" data-idx="${idx}" style="width:16px; height:16px; margin:0 auto; border-radius:3px; background:rgba(239,68,68,0.25); border:1px solid #ef4444; color:#ef4444; font-size:11px; font-weight:bold; line-height:15px; text-align:center;">✕</div>`
                : `<div class="pop-chk-box" data-idx="${idx}" style="width:16px; height:16px; margin:0 auto; border-radius:3px; background:#1f2937; border:1px solid #4b5563;"></div>`);

        const rowBg = isSelected ? 'rgba(59, 130, 246, 0.16)' : (isExcluded ? 'rgba(239, 68, 68, 0.08)' : 'transparent');
        const textDeco = isExcluded ? 'line-through' : 'none';
        const rowOpacity = isExcluded ? '0.45' : '1';

        rowsHtml += `
            <tr data-idx="${idx}" data-mid="${r.mId}" data-sales-id="${r.id || ''}" data-selected="${isSelected ? 'true' : 'false'}"
                style="border-bottom:1px solid #374151; cursor:pointer; background:${rowBg}; text-decoration:${textDeco}; opacity:${rowOpacity};">
                <td class="pop-chk-cell" data-idx="${idx}" style="padding:6px 2px; text-align:center; cursor:pointer;">${boxHtml}</td>
                <td style="padding:6px 4px; color:#d1d5db; text-align:center;">${r.dStr}</td>
                <td style="padding:6px 4px; color:#60a5fa; font-weight:bold; text-align:center;">${r.mId}</td>
                <td style="padding:6px 4px; color:#fff; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${r.mName}</td>
                <td style="padding:6px 4px; color:${r.lineColor}; font-weight:bold; text-align:center;">${r.lineLabel}</td>
                <td style="padding:6px 8px; color:#60a5fa; font-weight:bold; text-align:right;">${r.cv.toLocaleString('ko-KR')}</td>
                <td style="padding:6px 8px; color:#10b981; font-weight:bold; text-align:right;">${r.pv.toLocaleString('ko-KR')}</td>
            </tr>
        `;
    });

    tbody.innerHTML = rowsHtml;

    if (summaryCountEl) {
        if (hasSelection) {
            summaryCountEl.innerHTML = `<span style="color:#60a5fa; font-weight:bold;">선택 합계: ${selectedRows.length.toLocaleString('ko-KR')}건</span> <span style="color:#9ca3af; font-size:11px;">(검색 전체 ${rows.length}건)</span>`;
        } else if (excludedRows.length > 0) {
            summaryCountEl.innerHTML = `<span>적용 결과: <b style="color:#fff;">${targetSumRows.length.toLocaleString('ko-KR')}건</b></span> <span style="color:#ef4444; font-size:11px;">(제외 ${excludedRows.length}건)</span>`;
        } else {
            summaryCountEl.innerHTML = `검색 결과: <b style="color:#fff;">${rows.length.toLocaleString('ko-KR')}건</b>`;
        }
    }
    if (totalCvEl) totalCvEl.innerText = `총 ${sumCv.toLocaleString('ko-KR')} CV`;
    if (totalPvEl) totalPvEl.innerText = `총 ${sumPv.toLocaleString('ko-KR')} PV`;
};

window.openSalesSearchPopupWindow = function() {
    if (typeof window.hideInlineSalesSearchPanels === 'function') window.hideInlineSalesSearchPanels();

    if (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed) {
        window.salesSearchPopupWindow.focus();
        window.renderSalesSearchPopupContent(false, true);
        return window.salesSearchPopupWindow;
    }

    const savedW = parseInt(localStorage.getItem('bs_sales_search_popup_w') || '920', 10);
    const savedH = parseInt(localStorage.getItem('bs_sales_search_popup_h') || '780', 10);
    const w = Math.max(600, isNaN(savedW) ? 920 : savedW);
    const h = Math.max(450, isNaN(savedH) ? 780 : savedH);

    window.salesPopupState.anchorDate = new Date();
    const initDates = window.calculatePopupPeriodDates(window.salesPopupState.anchorDate, window.salesPopupState.unit || 'term');
    window.salesPopupState.startDate = initDates.start;
    window.salesPopupState.endDate = initDates.end;

    const popup = window.open('', 'SalesSearchPopup', `width=${w},height=${h},left=140,top=80,resizable=yes,scrollbars=yes`);
    if (!popup) return null;
    window.salesSearchPopupWindow = popup;

    const doc = popup.document;
    doc.open();
    doc.write(`
        <!DOCTYPE html>
        <html lang="ko">
        <head>
            <meta charset="UTF-8">
            <title>🔍 매출 기간 검색</title>
            <style>
                * { box-sizing: border-box; }
                body { margin: 0; padding: 0; background: #111827; color: #f9fafb; font-family: 'Pretendard', -apple-system, sans-serif; font-size: 12px; }
                .popup-header { position: sticky; top: 0; z-index: 100; display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; background: #1f2937; border-bottom: 1px solid #374151; }
                .filter-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 16px; background: #111827; border-bottom: 1px solid #374151; flex-wrap: wrap; }
                .summary-bar { display: flex; justify-content: space-between; align-items: center; padding: 8px 16px; background: #1f2937; border-bottom: 1px solid #374151; font-size: 11.5px; }
                .table-wrap { overflow-y: auto; max-height: calc(100vh - 145px); }
                table { width: 100%; border-collapse: collapse; table-layout: fixed; user-select: none; }
                th { background: #1f2937; position: sticky; top: 0; color: #9ca3af; z-index: 2; padding: 6px 4px; border-bottom: 1px solid #374151; font-weight: 600; font-size: 11.5px; }
                td { border-bottom: 1px solid #1f2937; font-size: 11px; }
                .ctrl-group { display: flex; align-items: center; gap: 4px; background: #1a2232; border: 1px solid #374151; padding: 3px 6px; border-radius: 6px; }
                select.nav-select { background: #1f2937; border: 1px solid #4b5563; color: #fff; border-radius: 4px; padding: 4px 8px; font-size: 11.5px; font-weight: bold; cursor: pointer; outline: none; }
                .nav-btn { background: #283344; border: 1px solid #3b4758; color: #e5e7eb; border-radius: 4px; padding: 4px 10px; font-size: 11px; font-weight: bold; cursor: pointer; }
                .date-badge-box { background: #111827; border: 1px solid #374151; color: #60a5fa; font-weight: bold; border-radius: 4px; padding: 4px 8px; font-size: 11.5px; text-align: center; outline: none; }
                select.line-select { background: #1f2937; border: 1px solid #4b5563; color: #fff; border-radius: 4px; padding: 4px 8px; font-size: 11.5px; outline: none; cursor: pointer; }
            </style>
        </head>
        <body>
            <div class="popup-header">
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:16px;">🔍</span>
                    <strong style="font-size:13.5px; color:#fff;">매출 기간 검색</strong>
                </div>
                <button type="button" id="btn-pop-close" style="background:#374151; border:1px solid #4b5563; color:#e5e7eb; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:bold; cursor:pointer;">창 닫기 ✕</button>
            </div>
            <div class="filter-bar">
                <div class="ctrl-group">
                    <select id="pop-period-unit" class="nav-select">
                        <option value="term" selected>이번기수</option>
                        <option value="month">이번달</option>
                        <option value="year">올해</option>
                    </select>
                    <div style="display:flex; gap:3px;">
                        <button type="button" id="btn-pop-prev" class="nav-btn">◀</button>
                        <button type="button" id="btn-pop-next" class="nav-btn">▶</button>
                    </div>
                    <span style="color:#4b5563; margin:0 4px;">|</span>
                    <input type="date" id="pop-start-date" class="date-badge-box" value="${initDates.start}">
                    <span style="color:#9ca3af; font-weight:bold;">~</span>
                    <input type="date" id="pop-end-date" class="date-badge-box" value="${initDates.end}">
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                    <span style="color:#9ca3af;">라인:</span>
                    <select id="pop-line-filter" class="line-select">
                        <option value="ALL">전체 라인</option>
                        <option value="본인">본인</option>
                        <option value="A라인">A라인</option>
                        <option value="B라인">B라인</option>
                    </select>
                </div>
            </div>
            <div class="summary-bar">
                <div id="pop-summary-count" style="color:#10b981; font-weight:bold;">검색 결과: 0건</div>
                <div>
                    <span id="pop-total-cv" style="color:#60a5fa; font-weight:bold;">총 0 CV</span>
                    <span style="color:#4b5563; margin:0 4px;">/</span>
                    <span id="pop-total-pv" style="color:#10b981; font-weight:bold;">총 0 PV</span>
                </div>
            </div>
            <div class="table-wrap">
                <table>
                    <colgroup>
                        <col style="width: 44px;"><col style="width: 88px;"><col style="width: 96px;"><col style="width: 84px;"><col style="width: 68px;"><col style="width: auto;"><col style="width: auto;">
                    </colgroup>
                    <thead>
                        <tr>
                            <th id="th-pop-reset" title="클릭 시 선택/제외 전체 초기화" style="cursor:pointer; color:#60a5fa; text-align:center;">선택</th>
                            <th style="text-align:center;">일자</th>
                            <th style="text-align:center;">회원ID</th>
                            <th style="text-align:center;">이름</th>
                            <th style="text-align:center;">라인</th>
                            <th style="text-align:right; padding-right:8px;">CV</th>
                            <th style="text-align:right; padding-right:8px;">PV</th>
                        </tr>
                    </thead>
                    <tbody id="pop-sales-tbody">
                        <tr><td colspan="7" style="padding:30px; text-align:center; color:#9ca3af;">데이터를 불러오는 중입니다...</td></tr>
                    </tbody>
                </table>
            </div>
        </body>
        </html>
    `);
    doc.close();

    const btnClose = doc.getElementById('btn-pop-close');
    if (btnClose) btnClose.addEventListener('click', () => popup.close());
    const btnPrev = doc.getElementById('btn-pop-prev');
    if (btnPrev) btnPrev.addEventListener('click', () => window.navPopupPeriod(-1));
    const btnNext = doc.getElementById('btn-pop-next');
    if (btnNext) btnNext.addEventListener('click', () => window.navPopupPeriod(1));

    const unitSel = doc.getElementById('pop-period-unit');
    if (unitSel) {
        unitSel.addEventListener('change', (e) => {
            window.salesPopupState.unit = e.target.value || 'term';
            window.salesPopupState.anchorDate = new Date();
            window.renderSalesSearchPopupContent(true, false);
        });
    }

    const startInp = doc.getElementById('pop-start-date');
    if (startInp) startInp.addEventListener('change', () => window.renderSalesSearchPopupContent(false, false));
    const endInp = doc.getElementById('pop-end-date');
    if (endInp) endInp.addEventListener('change', () => window.renderSalesSearchPopupContent(false, false));
    const lineSel = doc.getElementById('pop-line-filter');
    if (lineSel) {
        lineSel.addEventListener('change', (e) => {
            window.salesPopupState.lineFilter = e.target.value || 'ALL';
            window.renderSalesSearchPopupContent(false, true);
        });
    }

    const thReset = doc.getElementById('th-pop-reset');
    if (thReset) {
        thReset.addEventListener('click', () => {
            if (Array.isArray(window.salesPopupState.rows)) {
                window.salesPopupState.rows.forEach(r => { r.state = 'none'; });
                window.renderSalesPopupRowsAndTotals();
            }
        });
    }

    const tbody = doc.getElementById('pop-sales-tbody');
    if (tbody) {
        tbody.addEventListener('click', (e) => {
            const chkCell = e.target.closest('.pop-chk-cell, .pop-chk-box');
            if (chkCell) {
                e.preventDefault(); e.stopPropagation();
                const idx = Number(chkCell.getAttribute('data-idx'));
                const row = window.salesPopupState.rows[idx];
                if (row) {
                    row.state = (row.state === 'selected') ? 'none' : 'selected';
                    window.renderSalesPopupRowsAndTotals();
                }
                return;
            }
            const tr = e.target.closest('tr[data-mid]');
            if (tr) {
                const memberId = tr.getAttribute('data-mid');
                if (window.salesPopupState.rowClickTimer) clearTimeout(window.salesPopupState.rowClickTimer);
                window.salesPopupState.rowClickTimer = setTimeout(() => {
                    if (typeof window.executeNodeSingleClick === 'function' && memberId && memberId !== '-') {
                        window.executeNodeSingleClick(memberId);
                    }
                    window.salesPopupState.rowClickTimer = null;
                }, 220);
            }
        });

        tbody.addEventListener('dblclick', (e) => {
            const tr = e.target.closest('tr[data-idx]');
            if (!tr) return;
            e.preventDefault(); e.stopPropagation();
            if (window.salesPopupState.rowClickTimer) {
                clearTimeout(window.salesPopupState.rowClickTimer);
                window.salesPopupState.rowClickTimer = null;
            }
            const idx = Number(tr.getAttribute('data-idx'));
            const row = window.salesPopupState.rows[idx];
            if (row) {
                row.state = (row.state === 'excluded') ? 'none' : 'excluded';
                window.renderSalesPopupRowsAndTotals();
            }
        });
    }

    window.renderSalesSearchPopupContent(true, true);
    return popup;
};

window.toggleSalesSearchPopup = function(forceShow) {
    if (typeof window.hideInlineSalesSearchPanels === 'function') window.hideInlineSalesSearchPanels();
    const isPopupOpen = Boolean(window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed);
    const willShow = (forceShow !== undefined) ? Boolean(forceShow) : !isPopupOpen;

    if (willShow) window.openSalesSearchPopupWindow();
    else {
        if (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed) window.salesSearchPopupWindow.close();
        window.salesSearchPopupWindow = null;
    }

    const salesChk = window.findSalesSearchCheckbox();
    if (salesChk && salesChk.checked !== willShow) salesChk.checked = willShow;
};

window.reorganizePopupSettingsCategory = function(keepHidden = false) {
    const navChk = typeof window.findBizNavigatorCheckbox === 'function' ? window.findBizNavigatorCheckbox() : null;
    const salesChk = typeof window.findSalesSearchCheckbox === 'function' ? window.findSalesSearchCheckbox() : null;

    let menuDropdown = document.getElementById('settingsDropdown') || document.getElementById('settingsMenu') || document.querySelector('.settings-menu');
    if (!menuDropdown && navChk) menuDropdown = navChk.closest('#settingsDropdown, #settingsMenu, .settings-menu, .dropdown-menu');
    if (!menuDropdown) return;

    if (keepHidden) {
        menuDropdown.style.display = 'none';
        menuDropdown.classList.remove('show', 'active', 'open');
    }

    menuDropdown.style.setProperty('width', 'fit-content', 'important');
    menuDropdown.style.setProperty('min-width', '260px', 'important');
    menuDropdown.style.setProperty('max-width', '290px', 'important');
    menuDropdown.style.setProperty('padding', '14px 16px', 'important');
    menuDropdown.style.setProperty('box-sizing', 'border-box', 'important');

    const getRowWrapper = (chk) => chk ? (chk.closest('label, li, .setting-item, .menu-item, .option-row') || chk.parentElement) : null;
    let navRow = getRowWrapper(navChk);
    let salesRow = getRowWrapper(salesChk);

    let basicCol = null, detailCol = null, widgetCol = null;
    const allLabels = menuDropdown.querySelectorAll('label, li, .setting-item, .option-row');
    allLabels.forEach(lbl => {
        const txt = String(lbl.innerText || '');
        if (txt.includes('회원ID') || txt.includes('회원이름') || txt.includes('가입일')) {
            if (!basicCol) basicCol = lbl.closest('div, section, ul') || lbl.parentElement;
        } else if (txt.includes('추천인명') || txt.includes('추천인ID') || txt.includes('최종매출일')) {
            if (!detailCol) detailCol = lbl.closest('div, section, ul') || lbl.parentElement;
        } else if (txt.includes('매출/구독') || txt.includes('매출 및 구독') || txt.includes('실적/수당')) {
            if (!widgetCol) widgetCol = lbl.closest('div, section, ul') || lbl.parentElement;
        }
    });

    if (!basicCol || !detailCol || !widgetCol) return;

    let topColsWrap = document.getElementById('bs-settings-top-cols-wrap');
    if (!topColsWrap) {
        topColsWrap = document.createElement('div');
        topColsWrap.id = 'bs-settings-top-cols-wrap';
    }
    topColsWrap.style.cssText = `display: flex !important; flex-direction: row !important; justify-content: space-between !important; gap: 16px !important; width: 100% !important; box-sizing: border-box !important;`;

    basicCol.style.cssText = 'flex: 1 !important; display: flex !important; flex-direction: column !important; gap: 4px !important;';
    detailCol.style.cssText = 'flex: 1 !important; display: flex !important; flex-direction: column !important; gap: 4px !important;';
    topColsWrap.appendChild(basicCol);
    topColsWrap.appendChild(detailCol);

    widgetCol.id = 'bs-widget-settings-col';
    widgetCol.style.cssText = `width: 100% !important; display: flex !important; flex-direction: column !important; gap: 6px !important; margin-top: 10px !important; padding-top: 8px !important; border-top: 1px solid #374151 !important; box-sizing: border-box !important;`;

    let popupCol = document.getElementById('bs-popup-settings-col');
    if (!popupCol) {
        popupCol = document.createElement('div');
        popupCol.id = 'bs-popup-settings-col';
    }
    popupCol.style.cssText = `width: 100% !important; display: flex !important; flex-direction: column !important; gap: 6px !important; margin-top: 10px !important; padding-top: 8px !important; border-top: 1px solid #374151 !important; box-sizing: border-box !important;`;
    popupCol.innerHTML = '<div style="font-size:12px; font-weight:bold; color:#3b82f6; margin-bottom:2px;">팝업 설정</div>';

    if (!navRow || !navRow.querySelector('input[type="checkbox"]')) {
        navRow = document.createElement('label');
        const isChecked = Boolean(window.bizNavPopupWindow && !window.bizNavPopupWindow.closed);
        navRow.innerHTML = `<input type="checkbox" id="chk-navigator"${isChecked ? ' checked' : ''}> <span>비지네스 내비게이터</span>`;
    }
    navRow.style.cssText = 'display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; color:#e5e7eb; padding:2px 0; width:fit-content;';
    popupCol.appendChild(navRow);

    if (!salesRow || !salesRow.querySelector('input[type="checkbox"]')) {
        salesRow = document.createElement('label');
        const isChecked = Boolean(window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed);
        salesRow.innerHTML = `<input type="checkbox" id="chk-sales-search"${isChecked ? ' checked' : ''}> <span>매출 기간 검색</span>`;
    }
    salesRow.style.cssText = 'display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; color:#e5e7eb; padding:2px 0; width:fit-content;';
    popupCol.appendChild(salesRow);

    let badgeThresholdRow = document.getElementById('bs-badge-threshold-row');
    if (!badgeThresholdRow) {
        badgeThresholdRow = document.createElement('div');
        badgeThresholdRow.id = 'bs-badge-threshold-row';
    }
    badgeThresholdRow.style.cssText = `width: 100% !important; display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 8px !important; padding: 6px 0 2px 0 !important; font-size: 11.5px !important; color: #e5e7eb !important; border-top: 1px dashed #374151 !important; margin-top: 6px !important; box-sizing: border-box !important;`;

    const savedPct = parseInt(localStorage.getItem('bs_badge_threshold_pct') || '80', 10);
    window.badgeThresholdRatio = savedPct / 100;

    badgeThresholdRow.innerHTML = `
        <span style="color: #60a5fa; font-weight: bold;">배지 표시 기준 (달성률)</span>
        <div style="display: flex; align-items: center; gap: 3px;">
            <input type="number" id="inp-badge-threshold" value="${savedPct}" min="10" max="100" step="10" style="width: 44px; background: #111827; border: 1px solid #4b5563; color: #fbbf24; font-weight: bold; border-radius: 4px; padding: 2px 4px; text-align: center; font-size: 11px;">
            <span style="color: #9ca3af; font-size: 11px;">% 이상</span>
        </div>
    `;

    menuDropdown.innerHTML = '';
    menuDropdown.appendChild(topColsWrap);
    menuDropdown.appendChild(widgetCol);
    menuDropdown.appendChild(popupCol);
    menuDropdown.appendChild(badgeThresholdRow);
};

window.renderTreeCardStatusBadges = async function() {
    if (typeof window.loadDbCompensationRates === 'function') await window.loadDbCompensationRates();

    let teamMap = window.lastAllMembersTeamBonusMap instanceof Map ? window.lastAllMembersTeamBonusMap : null;
    if (!teamMap) {
        const allSales = window.allSalesData || (typeof window.getAllSalesListFromDB === 'function' ? window.getAllSalesListFromDB() : (window.integrated_sales_history || []));
        if (Array.isArray(allSales) && allSales.length > 0 && typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
            teamMap = window.computeAllMembersTeamBonusByPeriod(allSales, null);
            window.lastAllMembersTeamBonusMap = teamMap;
        }
    }

    const preferredOrderKey = typeof window.getCurrentSelectedPeriodOrderKey === 'function' ? window.getCurrentSelectedPeriodOrderKey(teamMap) : null;
    const cardMap = new Map();
    const candidateNodes = document.querySelectorAll('.node-card, .tree-node, [id^="card_"], [data-member-id]');

    candidateNodes.forEach(el => {
        if (!el || el.closest('#perfWidget') || el.closest('#bonusDetailModal') || el.closest('#salesWidget')) return;
        let memberId = el.getAttribute('data-member-id') || el.id?.replace(/^card_/, '');
        if (!memberId || !/V[KJ]-[A-Z0-9]+/i.test(memberId)) {
            const txt = String(el.innerText || '');
            const match = txt.match(/V[KJ]-[A-Z0-9]+/i);
            if (match) memberId = match[0];
        }
        if (!memberId || !/V[KJ]-[A-Z0-9]+/i.test(memberId)) return;
        cardMap.set(memberId.toUpperCase(), el);
    });

    cardMap.forEach((cardEl, memberId) => {
        const oldBadge = cardEl.querySelector('.bs-card-top-badges');
        if (oldBadge) oldBadge.remove();

        if (typeof window.evaluateMemberCardBadgeStatus !== 'function') return;
        const status = window.evaluateMemberCardBadgeStatus(memberId, teamMap, preferredOrderKey);
        if (!status || (!status.showPromoBadge && !status.showMaintBadge)) return;

        if (window.getComputedStyle(cardEl).position === 'static') cardEl.style.position = 'relative';
        cardEl.style.overflow = 'visible';

        const badgeWrap = document.createElement('div');
        badgeWrap.className = 'bs-card-top-badges';
        badgeWrap.style.cssText = 'position:absolute; top:-6px; right:-6px; display:flex; flex-direction:row; gap:3px; z-index:9999; pointer-events:auto;';

        if (status.showPromoBadge) {
            const pBadge = document.createElement('span');
            pBadge.innerText = '승급';
            pBadge.title = `[승급 ${status.promoPct}% 달성] 목표: ${status.promoTargetRank}`;
            pBadge.style.cssText = 'background:linear-gradient(135deg, #2563eb, #1d4ed8); color:#fff; font-size:10px; font-weight:800; line-height:1; padding:3px 6px; border-radius:4px; border:1px solid #60a5fa; box-shadow:0 2px 5px rgba(0,0,0,0.6); white-space:nowrap; cursor:pointer;';
            badgeWrap.appendChild(pBadge);
        }

        if (status.showMaintBadge) {
            const mBadge = document.createElement('span');
            mBadge.innerText = '품위유지';
            mBadge.title = `[품위유지 ${status.maintPct}% 달성]`;
            mBadge.style.cssText = 'background:linear-gradient(135deg, #059669, #047857); color:#fff; font-size:10px; font-weight:800; line-height:1; padding:3px 6px; border-radius:4px; border:1px solid #34d399; box-shadow:0 2px 5px rgba(0,0,0,0.6); white-space:nowrap; cursor:pointer;';
            badgeWrap.appendChild(mBadge);
        }

        cardEl.appendChild(badgeWrap);
    });
};

// ============================================================================
// [12] 좌측 '매출 및 구독 내역' 패널 CRUD (행 추가/수기 쉼표 입력/삭제 & TiDB 저장)
// ============================================================================
window.deletedSaleDbIds = window.deletedSaleDbIds || new Set();
window.hasUnsavedSalesChanges = false;

window.parseCommaNumber = function(val) {
    if (val === undefined || val === null || val === '') return 0;
    const cleaned = String(val).replace(/[^0-9.-]/g, '');
    const num = Number(cleaned);
    return isNaN(num) ? 0 : num;
};

window.formatCommaString = function(val) {
    if (val === undefined || val === null || val === '') return '';
    const cleaned = String(val).replace(/[^0-9-]/g, '');
    if (cleaned === '' || cleaned === '-') return cleaned;
    const num = Number(cleaned);
    return isNaN(num) ? '' : num.toLocaleString('ko-KR');
};

window.onSaleNumberInput = function(inputEl) {
    if (!inputEl) return;
    const rawDigits = inputEl.value.replace(/[^0-9]/g, '');
    inputEl.value = rawDigits ? Number(rawDigits).toLocaleString('ko-KR') : '';
    window.onSaleRowFieldChange(inputEl);
};

window.markSalesUnsaved = function(isDirty) {
    window.hasUnsavedSalesChanges = isDirty;
    const salesW = document.getElementById('salesWidget') || window.getSmartLeftPanel();
    const saveBtn = salesW ? salesW.querySelector('.widget-header button, #salesWidgetHeader button') : null;
    const statusEl = document.getElementById('sales-sync-status');

    if (saveBtn) {
        if (isDirty) {
            saveBtn.style.setProperty('color', '#fbbf24', 'important');
            saveBtn.title = '변경된 매출 내역이 있습니다. 클릭하여 TiDB에 저장하세요!';
        } else {
            saveBtn.style.removeProperty('color');
            saveBtn.title = '현재 매출 내역 TiDB 저장';
        }
    }
    if (statusEl) {
        statusEl.innerText = isDirty ? '● 미저장 변경있음 (상단 💾 클릭)' : '✓ TiDB 동기화됨';
        statusEl.style.color = isDirty ? '#fbbf24' : '#10b981';
    }
};

// [12-3] 좌측 패널 내부 모든 박스(검색창 ~ 행 추가 버튼 ~ 총 건수 ~ 테이블 ~ 합계) 간격을 8px로 균일하게 정렬
window.ensureSalesPanelCRUDLayout = function() {
    const salesW = document.getElementById('salesWidget') ? document.getElementById('salesWidget') : window.getSmartLeftPanel();
    if (!salesW) return null;

    if (!salesW.dataset.initCollapsed) {
        salesW.dataset.initCollapsed = 'true';
        salesW.classList.add('closed');
        salesW.style.setProperty('transform', 'translateX(-100%)', 'important');
        const perfW = document.getElementById('perfWidget');
        if (perfW) perfW.style.setProperty('left', '0px', 'important');
    }

    const headerSaveBtn = salesW.querySelector('.widget-header button, #salesWidgetHeader button');
    if (headerSaveBtn) {
        headerSaveBtn.title = '현재 매출 내역 TiDB 즉시 저장';
        headerSaveBtn.onclick = function(e) {
            e.preventDefault();
            e.stopPropagation();
            window.saveAllMemberSalesToTiDB();
        };
    }

    const bodyEl = salesW.querySelector('.widget-body') ? salesW.querySelector('.widget-body') : salesW;
    bodyEl.style.setProperty('display', 'flex', 'important');
    bodyEl.style.setProperty('flex-direction', 'column', 'important');
    bodyEl.style.setProperty('height', 'calc(100% - 52px)', 'important');
    bodyEl.style.setProperty('overflow', 'hidden', 'important');
    bodyEl.style.setProperty('padding', '10px 10px 8px 10px', 'important');
    bodyEl.style.setProperty('gap', '8px', 'important');
    bodyEl.style.setProperty('box-sizing', 'border-box', 'important');

    // 1. 기존 HTML 구형 테이블 헤더 및 빈 여백 컨테이너 숨김 + 검색창 컨테이너 외부 여백 초기화
    let existingRowsContainer = document.getElementById('sales-rows-container') ? document.getElementById('sales-rows-container') : document.getElementById('sales-list-tbody');
    if (existingRowsContainer && existingRowsContainer.tagName !== 'TBODY') {
        existingRowsContainer.style.setProperty('display', 'none', 'important');
    }

    Array.from(bodyEl.children).forEach(function(child) {
        if (child.id === 'sales-crud-wrapper') return;

        // 검색창(패널 회원명 / ID 검색...)을 감싸는 박스의 불필요한 바깥 여백을 0으로 통일
        const searchInp = child.querySelector('input[type="text"], input[type="search"], #salesSearchInput');
        if (searchInp) {
            child.style.setProperty('flex-shrink', '0', 'important');
            child.style.setProperty('margin', '0', 'important');
            child.style.setProperty('padding', '0', 'important');
            child.style.setProperty('border', 'none', 'important');
            if (searchInp.parentElement && searchInp.parentElement !== child && searchInp.parentElement !== bodyEl) {
                searchInp.parentElement.style.setProperty('margin', '0', 'important');
            }
            return;
        }

        const txt = (child.innerText ? child.innerText : '').trim();
        if (txt.includes('MMDD')) {
            child.style.setProperty('flex-shrink', '0', 'important');
            child.style.setProperty('margin', '0', 'important');
            child.style.setProperty('padding', '2px 0 0 0', 'important');
            return;
        }

        if ((txt.includes('구분') && txt.includes('날짜')) ? true : (child.tagName === 'TABLE' ? true : (child.classList.contains('sales-table-header') ? true : child.classList.contains('table-scroll-container')))) {
            child.style.setProperty('display', 'none', 'important');
        }
    });

    bodyEl.querySelectorAll('div, table, thead').forEach(function(el) {
        if (el.closest('#sales-crud-wrapper')) return;
        if (el.querySelector('input')) return;
        const t = (el.innerText ? el.innerText : '').replace(/\s+/g, ' ').trim();
        if (t === '구분 날짜 ↑ CV PV' ? true : (t === '구분 날짜 ↓ CV PV' ? true : (t === '구분 날짜 CV PV'))) {
            el.style.setProperty('display', 'none', 'important');
            if (el.nextElementSibling && el.nextElementSibling.id !== 'sales-crud-wrapper' && !el.nextElementSibling.innerText.includes('MMDD')) {
                el.nextElementSibling.style.setProperty('display', 'none', 'important');
            }
        }
    });

    let crudWrapper = document.getElementById('sales-crud-wrapper');
    if (!crudWrapper) {
        crudWrapper = document.createElement('div');
        crudWrapper.id = 'sales-crud-wrapper';
    }

    // 🌟 검색창과의 간격 및 내부 박스들 사이의 간격을 모두 동일하게 8px(gap: 8px, padding: 0)로 통일!
    crudWrapper.style.cssText = 'display: flex !important; flex-direction: column !important; flex: 1 !important; min-height: 0 !important; overflow: hidden !important; padding: 0 !important; margin: 0 !important; gap: 8px !important; box-sizing: border-box !important;';

    if (!crudWrapper.dataset.layoutBuiltV39) {
        crudWrapper.dataset.layoutBuiltV39 = 'true';
        crudWrapper.innerHTML = [
            '<div style="flex-shrink: 0; margin: 0; padding: 0;">',
            '    <button type="button" onclick="window.appendBlankSaleRow()" style="width: 100%; height: 34px; padding: 0 8px; background: #1f2937; color: #60a5fa; border: 1px dashed #4b5563; border-radius: 6px; font-size: 11.5px; font-weight: bold; cursor: pointer; display: flex; align-items: center; justify-content: center; box-sizing: border-box;">+ 매출 / 구독 행 추가</button>',
            '</div>',
            '<div style="display: flex; justify-content: space-between; align-items: center; height: 32px; padding: 0 10px; background: #1f2937; border: 1px solid #374151; border-radius: 6px; font-size: 11px; color: #d1d5db; flex-shrink: 0; box-sizing: border-box; margin: 0;">',
            '    <span id="sales-count-label">총 0건</span>',
            '    <span id="sales-sync-status" style="font-size: 10px; color: #10b981;">● 연동 대기</span>',
            '</div>',
            '<div id="sales-table-scroll-box" style="flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; border: 1px solid #374151; border-radius: 6px; background: #111827; display: flex; flex-direction: column; margin: 0;">',
            '    <table style="width: 100%; border-collapse: collapse; font-size: 11px; table-layout: fixed;">',
            '        <colgroup><col style="width: 44px;"><col style="width: 78px;"><col style="width: auto;"><col style="width: auto;"><col style="width: 24px;"></colgroup>',
            '        <thead style="background: #1f2937; color: #9ca3af; position: sticky; top: 0; z-index: 2;">',
            '            <tr>',
            '                <th style="padding: 6px 2px; border-bottom: 1px solid #374151; text-align: center;">구분</th>',
            '                <th style="padding: 6px 2px; border-bottom: 1px solid #374151; text-align: center; cursor: pointer;" onclick="window.toggleSalesSortOrder()">날짜 <span id="sales-sort-arrow">↓</span></th>',
            '                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: right;">CV</th>',
            '                <th style="padding: 6px 4px; border-bottom: 1px solid #374151; text-align: right;">PV</th>',
            '                <th style="padding: 6px 1px; border-bottom: 1px solid #374151; text-align: center;">✕</th>',
            '            </tr>',
            '        </thead>',
            '        <tbody id="sales-crud-tbody">',
            '            <tr><td colspan="5" style="padding: 25px 10px; text-align: center; color: #6b7280;">계보도에서 회원 카드를 선택해 주세요.</td></tr>',
            '        </tbody>',
            '    </table>',
            '</div>',
            '<div style="display: flex; justify-content: space-between; align-items: center; height: 32px; padding: 0 10px; background: #1f2937; border: 1px solid #374151; border-radius: 6px; font-size: 11px; color: #d1d5db; flex-shrink: 0; box-sizing: border-box; margin: 0;">',
            '    <span style="color: #9ca3af;">합계</span>',
            '    <span><b id="sales-sum-cv" style="color: #60a5fa;">0</b> CV / <b id="sales-sum-pv" style="color: #10b981;">0</b> PV</span>',
            '</div>'
        ].join('\n');
    }

    const footerHint = Array.from(bodyEl.children).find(function(el) {
        return el !== crudWrapper && (el.innerText ? el.innerText : '').includes('MMDD');
    });

    if (footerHint) {
        if (crudWrapper.nextElementSibling !== footerHint) {
            bodyEl.insertBefore(crudWrapper, footerHint);
        }
    } else if (crudWrapper.parentElement !== bodyEl) {
        bodyEl.appendChild(crudWrapper);
    }

    return crudWrapper;
};

window.toggleSalesSortOrder = function() {
    window.salesSortOrder = (window.salesSortOrder === 'asc') ? 'desc' : 'asc';
    const arrowEl = document.getElementById('sales-sort-arrow');
    if (arrowEl) arrowEl.innerText = (window.salesSortOrder === 'asc') ? '↑' : '↓';
    if (window.currentSelectedId) window.renderMemberSalesList(window.currentSelectedId);
};

window.buildSaleRowHTML = function(rowObj, isNewRow = false) {
    const dbId = rowObj._dbId || rowObj.id || ('new_' + Date.now() + '_' + Math.floor(Math.random() * 1000));
    const cat = (rowObj.category === '구독' || rowObj.is_subscription == 1) ? '구독' : '매출';
    const dStr = window.cleanDateStr(rowObj.transaction_date || rowObj.date || window.getTodayString());

    const rawCv = (rowObj.cv !== undefined && rowObj.cv !== null && rowObj.cv !== '') ? window.parseCommaNumber(rowObj.cv) : '';
    const rawPv = (rowObj.pv !== undefined && rowObj.pv !== null && rowObj.pv !== '') ? window.parseCommaNumber(rowObj.pv) : '';
    const cvDisplay = (rawCv !== '') ? rawCv.toLocaleString('ko-KR') : '';
    const pvDisplay = (rawPv !== '') ? rawPv.toLocaleString('ko-KR') : '';

    return `
        <tr class="sale-edit-row" data-sale-id="${dbId}" data-is-new="${isNewRow ? 'true' : 'false'}" data-dirty="${isNewRow ? 'true' : 'false'}" style="border-bottom: 1px solid #1f2937; background: ${isNewRow ? 'rgba(59, 130, 246, 0.1)' : 'transparent'};">
            <td style="padding: 3px 1px;">
                <select class="edit-sale-cat" onchange="window.onSaleRowFieldChange(this)" style="width: 100%; background: #111827; color: ${cat === '구독' ? '#f59e0b' : '#e5e7eb'}; border: 1px solid #374151; border-radius: 3px; padding: 3px 0px; font-size: 10.5px; font-weight: bold; text-align: center;">
                    <option value="매출" ${cat === '매출' ? 'selected' : ''}>매출</option>
                    <option value="구독" ${cat === '구독' ? 'selected' : ''}>구독</option>
                </select>
            </td>
            <td style="padding: 3px 1px;">
                <input type="text" class="edit-sale-date" value="${dStr}" placeholder="MMDD" onblur="window.formatDateMMDD(this); window.onSaleRowFieldChange(this);" onkeydown="if(event.key==='Enter') this.blur();" style="width: 100%; box-sizing: border-box; background: #111827; color: #d1d5db; border: 1px solid #374151; border-radius: 3px; padding: 3px 2px; font-size: 10.5px; text-align: center;">
            </td>
            <td style="padding: 3px 2px;">
                <input type="text" inputmode="numeric" class="edit-sale-cv" value="${cvDisplay}" placeholder="0" oninput="window.onSaleNumberInput(this);" onkeydown="if(event.key==='Enter') window.saveAllMemberSalesToTiDB();" style="width: 100%; box-sizing: border-box; background: #111827; color: #60a5fa; font-weight: bold; border: 1px solid #374151; border-radius: 3px; padding: 3px 4px; font-size: 11px; text-align: right;">
            </td>
            <td style="padding: 3px 2px;">
                <input type="text" inputmode="numeric" class="edit-sale-pv" value="${pvDisplay}" placeholder="0" oninput="window.onSaleNumberInput(this);" onkeydown="if(event.key==='Enter') window.saveAllMemberSalesToTiDB();" style="width: 100%; box-sizing: border-box; background: #111827; color: #10b981; font-weight: bold; border: 1px solid #374151; border-radius: 3px; padding: 3px 4px; font-size: 11px; text-align: right;">
            </td>
            <td style="padding: 3px 1px; text-align: center;">
                <button onclick="window.deleteSaleRecord('${dbId}', this)" style="background: transparent; color: #ef4444; border: 1px solid #374151; border-radius: 3px; cursor: pointer; padding: 2px 3px; font-size: 10px; font-weight: bold;">✕</button>
            </td>
        </tr>
    `;
};

window.onSaleRowFieldChange = function(inputEl) {
    const tr = inputEl ? inputEl.closest('tr.sale-edit-row') : null;
    if (tr) tr.setAttribute('data-dirty', 'true');
    window.markSalesUnsaved(true);
    window.recalcSalesPanelSummary();
};

window.recalcSalesPanelSummary = function() {
    const rows = document.querySelectorAll('#sales-crud-tbody tr.sale-edit-row');
    let totalCv = 0, totalPv = 0;
    rows.forEach(tr => {
        totalCv += window.parseCommaNumber(tr.querySelector('.edit-sale-cv')?.value);
        totalPv += window.parseCommaNumber(tr.querySelector('.edit-sale-pv')?.value);
    });
    const countLabel = document.getElementById('sales-count-label');
    const sumCvEl = document.getElementById('sales-sum-cv');
    const sumPvEl = document.getElementById('sales-sum-pv');
    if (countLabel) countLabel.innerText = `총 ${rows.length}건`;
    if (sumCvEl) sumCvEl.innerText = totalCv.toLocaleString('ko-KR');
    if (sumPvEl) sumPvEl.innerText = totalPv.toLocaleString('ko-KR');
};

window.appendBlankSaleRow = function() {
    const memberId = window.currentSelectedId;
    if (!memberId) return alert('먼저 계보도에서 매출을 등록할 회원 카드를 클릭해 선택해 주세요.');
    window.ensureSalesPanelCRUDLayout();
    const tbody = document.getElementById('sales-crud-tbody');
    if (!tbody) return;
    if (!tbody.querySelector('tr.sale-edit-row')) tbody.innerHTML = '';

    tbody.insertAdjacentHTML('beforeend', window.buildSaleRowHTML({ id: 'new_' + Date.now(), category: '매출', transaction_date: window.getTodayString(), cv: '', pv: '' }, true));
    window.markSalesUnsaved(true);
    window.recalcSalesPanelSummary();
};

window.loadMemberSales = async function(memberId, showToast = false) {
    window.ensureSalesPanelCRUDLayout();
    window.deletedSaleDbIds.clear();
    const tbody = document.getElementById('sales-crud-tbody');
    const statusEl = document.getElementById('sales-sync-status');

    if (!memberId) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="padding: 25px 10px; text-align: center; color: #6b7280;">계보도에서 회원 카드를 선택해 주세요.</td></tr>`;
        window.recalcSalesPanelSummary();
        return;
    }

    const normTarget = String(memberId).trim().toLowerCase().replace(/^v[kj]-?/, '');

    if (window.API_BASE) {
        try {
            const res = await fetch(`${window.API_BASE}/api/sales/history?member_id=${encodeURIComponent(memberId)}`);
            if (res.ok) {
                const dbRows = await res.json();
                if (Array.isArray(dbRows)) {
                    window.integrated_sales_history = (window.integrated_sales_history || []).filter(item => String(item.member_id || '').trim().toLowerCase().replace(/^v[kj]-?/, '') !== normTarget);
                    dbRows.forEach(r => {
                        window.integrated_sales_history.push({
                            id: r.id, _dbId: r.id, member_id: r.member_id,
                            category: r.category || '매출',
                            transaction_date: window.cleanDateStr(r.transaction_date || r.date || ''),
                            cv: window.parseCommaNumber(r.cv), pv: window.parseCommaNumber(r.pv)
                        });
                    });
                }
            }
            window.markSalesUnsaved(false);
            if (statusEl) { statusEl.innerText = showToast ? '✓ TiDB 저장 완료!' : '● TiDB 실시간 연동됨'; statusEl.style.color = '#10b981'; }
        } catch (err) {}
    }

    window.renderMemberSalesList(memberId);
};

window.loadTargetData = window.loadMemberSales;
window.renderSalesWidget = function() {
    if (window.currentSelectedId) window.renderMemberSalesList(window.currentSelectedId);
};

window.renderMemberSalesList = function(memberId) {
    window.ensureSalesPanelCRUDLayout();
    const tbody = document.getElementById('sales-crud-tbody');
    if (!tbody || !memberId) return;

    const normTarget = String(memberId).trim().toLowerCase().replace(/^v[kj]-?/, '');
    const allSales = window.integrated_sales_history || [];
    const memberSales = allSales.filter(item => item && String(item.member_id || item.memberId || '').trim().toLowerCase().replace(/^v[kj]-?/, '') === normTarget);

    memberSales.sort((a, b) => {
        const dA = window.cleanDateStr(a.transaction_date || a.date || '');
        const dB = window.cleanDateStr(b.transaction_date || b.date || '');
        return window.salesSortOrder === 'asc' ? dA.localeCompare(dB) : dB.localeCompare(dA);
    });

    if (memberSales.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="padding: 25px 10px; text-align: center; color: #9ca3af;">등록된 매출/구독 내역이 없습니다.</td></tr>`;
    } else {
        tbody.innerHTML = memberSales.map(row => window.buildSaleRowHTML(row, false)).join('');
    }
    window.recalcSalesPanelSummary();
};

window.refreshAfterSalesMutation = async function(memberId) {
    if (!memberId) return;
    if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
    if (typeof window.calculateLocalPerformance === 'function') window.calculateLocalPerformance(memberId);
};

window.saveAllMemberSalesToTiDB = async function() {
    const memberId = window.currentSelectedId;
    if (!memberId) return alert('먼저 계보도에서 회원을 선택해 주세요.');
    const tbody = document.getElementById('sales-crud-tbody');
    if (!tbody) return;

    const rows = Array.from(tbody.querySelectorAll('tr.sale-edit-row'));
    try {
        for (const delId of Array.from(window.deletedSaleDbIds)) {
            if (window.API_BASE) await fetch(`${window.API_BASE}/api/sales/history/${encodeURIComponent(delId)}`, { method: 'DELETE' });
            window.deletedSaleDbIds.delete(delId);
        }

        for (const tr of rows) {
            const saleId = tr.getAttribute('data-sale-id');
            const isNew = tr.getAttribute('data-is-new') === 'true' || String(saleId).startsWith('new_');
            const isDirty = tr.getAttribute('data-dirty') === 'true';

            const catEl = tr.querySelector('.edit-sale-cat');
            const dateEl = tr.querySelector('.edit-sale-date');
            const cvEl = tr.querySelector('.edit-sale-cv');
            const pvEl = tr.querySelector('.edit-sale-pv');

            if (dateEl && typeof window.formatDateMMDD === 'function') window.formatDateMMDD(dateEl, false);

            const category = catEl ? catEl.value : '매출';
            const transaction_date = (dateEl && dateEl.value.trim()) ? window.cleanDateStr(dateEl.value.trim()) : window.getTodayString();
            const cv = window.parseCommaNumber(cvEl?.value);
            const pv = window.parseCommaNumber(pvEl?.value);

            if (isNew && cv === 0 && pv === 0) { tr.remove(); continue; }

            if ((isNew || isDirty) && window.API_BASE) {
                const res = await fetch(`${window.API_BASE}/api/sales/history`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: isNew ? null : saleId, _dbId: isNew ? null : saleId, member_id: memberId, category, transaction_date, cv, pv })
                });
                const data = await res.json();
                if (data && data.id) tr.setAttribute('data-sale-id', String(data.id));
                tr.setAttribute('data-is-new', 'false');
                tr.setAttribute('data-dirty', 'false');
            }
        }

        await window.loadMemberSales(memberId, true);
        await window.refreshAfterSalesMutation(memberId);
        window.markSalesUnsaved(false);
    } catch (err) {
        alert(`매출 저장 중 오류가 발생했습니다: ${err.message}`);
    }
};

window.deleteSaleRecord = async function(saleId, btnEl) {
    const memberId = window.currentSelectedId;
    const tr = btnEl ? btnEl.closest('tr.sale-edit-row') : document.querySelector(`#sales-crud-tbody tr[data-sale-id="${saleId}"]`);
    const isNew = tr && (tr.getAttribute('data-is-new') === 'true' || String(saleId).startsWith('new_'));

    if (isNew) {
        if (tr) tr.remove();
        window.recalcSalesPanelSummary();
        return;
    }

    if (!memberId || !saleId) return;
    if (!confirm('선택한 매출/구독 내역을 삭제하시겠습니까?')) return;

    try {
        if (window.API_BASE) await fetch(`${window.API_BASE}/api/sales/history/${encodeURIComponent(saleId)}`, { method: 'DELETE' });
        window.integrated_sales_history = (window.integrated_sales_history || []).filter(item => String(item._dbId || item.id) !== String(saleId));
        if (tr) tr.remove();
        window.recalcSalesPanelSummary();
        await window.refreshAfterSalesMutation(memberId);
    } catch (err) {}
};

// ============================================================================
// [13] 통합 회원/추천인 검색 및 복수 카드 선택(하이라이트) 유지 로직
// ============================================================================
window.searchedHighlightIds = new Set();

window.normalizeSearchTerm = function(str) {
    if (!str) return '';
    return String(str).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
};

window.panToMemberCard = function(memberId) {
    const wrapper = document.getElementById('tree-wrapper');
    const container = document.getElementById('canvas-container') || document.body;
    if (!wrapper || !container || !memberId) return;

    let targetCard = null;
    document.querySelectorAll('.node-card').forEach(el => {
        const cardId = el.id.replace(/^card_/, '');
        if (typeof window.isSameMemberId === 'function' && window.isSameMemberId(cardId, memberId)) targetCard = el;
    });
    if (!targetCard) return;

    let offsetLeftSum = 0, offsetTopSum = 0, curr = targetCard;
    while (curr && curr !== wrapper) {
        offsetLeftSum += curr.offsetLeft;
        offsetTopSum += curr.offsetTop;
        curr = curr.offsetParent;
    }

    const cardCenterX = offsetLeftSum + (targetCard.offsetWidth / 2);
    const cardCenterY = offsetTopSum + (targetCard.offsetHeight / 2);
    const containerWidth = container.clientWidth || window.innerWidth;
    const containerHeight = container.clientHeight || window.innerHeight;

    window.panX = (containerWidth / 2) - (cardCenterX * window.scale);
    window.panY = (containerHeight / 3) - (cardCenterY * window.scale);

    wrapper.style.setProperty('transform-origin', '0 0', 'important');
    wrapper.style.setProperty('transform', `translate(${window.panX}px, ${window.panY}px) scale(${window.scale})`, 'important');
};

window.applyCardHighlights = function() {
    document.querySelectorAll('.node-card').forEach(el => {
        const cardId = el.id.replace(/^card_/, '');
        const normCardId = window.normalizeSearchTerm(cardId);
        const isSelected = window.currentSelectedId && typeof window.isSameMemberId === 'function' && window.isSameMemberId(cardId, window.currentSelectedId);
        const isSearched = window.searchedHighlightIds && window.searchedHighlightIds.has(normCardId);

        if (isSearched) {
            el.style.setProperty('border', '2.5px solid #f59e0b', 'important');
            el.style.setProperty('box-shadow', '0 0 18px rgba(245, 158, 11, 0.85)', 'important');
        } else if (isSelected) {
            el.style.setProperty('border', '2px solid #10b981', 'important');
            el.style.setProperty('box-shadow', '0 0 12px rgba(16, 185, 129, 0.5)', 'important');
        } else {
            el.style.removeProperty('border');
            el.style.removeProperty('box-shadow');
        }
    });
};

window.searchMember = function(customKeyword) {
    const inputEl = document.getElementById('searchInput');
    const rawKeyword = (typeof customKeyword === 'string' ? customKeyword : (inputEl ? inputEl.value : '')).trim();
    if (!rawKeyword) {
        window.searchedHighlightIds.clear();
        window.applyCardHighlights();
        return;
    }

    const normKey = window.normalizeSearchTerm(rawKeyword);
    const uniqueMembers = typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : [];

    const matchedNodes = uniqueMembers.filter(m => {
        if (!m || !m.id) return false;
        const mIdNorm = window.normalizeSearchTerm(m.id);
        const mName = String(m.name || '').trim().toLowerCase();
        return mIdNorm.includes(normKey) || mName.includes(normKey);
    });

    if (matchedNodes.length === 0) return alert(`'${rawKeyword}'에 해당하는 회원을 찾을 수 없습니다.`);

    window.searchedHighlightIds.clear();
    matchedNodes.forEach(m => window.searchedHighlightIds.add(window.normalizeSearchTerm(m.id)));
    window.applyCardHighlights();
    window.panToMemberCard(matchedNodes[0].id);
};

// ============================================================================
// [14] 줌/드래그 및 캔버스 상호작용
// ============================================================================
window.changeZoom = function(delta, mouseX = null, mouseY = null) {
    const wrapper = document.getElementById('tree-wrapper');
    const container = document.getElementById('canvas-container') || document.body;
    if (!wrapper || !container) return;

    const oldScale = window.scale || 0.85;
    window.scale = Math.min(3, Math.max(0.1, oldScale + delta));

    let targetX = container.getBoundingClientRect().width / 2;
    let targetY = container.getBoundingClientRect().height / 2;
    if (mouseX !== null && mouseY !== null) {
        targetX = mouseX - container.getBoundingClientRect().left;
        targetY = mouseY - container.getBoundingClientRect().top;
    }

    window.panX = targetX - ((targetX - window.panX) / oldScale * window.scale);
    window.panY = targetY - ((targetY - window.panY) / oldScale * window.scale);

    wrapper.style.setProperty('transform-origin', '0 0', 'important');
    wrapper.style.setProperty('transform', `translate(${window.panX}px, ${window.panY}px) scale(${window.scale})`, 'important');
};

window.resetZoomAndPan = window.centerRootNode;

let isDraggingCanvas = false;
let canvasDragStartX = 0, canvasDragStartY = 0;

// 🌟 최상위 파트너 상단 한계선 계산 공용 함수 (드래그 & 휠 공통 사용)
window.clampPanYToTopBoundary = function(candidatePanY) {
    const wrapper = document.getElementById('tree-wrapper') || document.querySelector('.tree-wrapper');
    if (!wrapper) return candidatePanY;

    const cards = wrapper.querySelectorAll('.node-card');
    if (!cards || cards.length === 0) return candidatePanY;

    let minCardTop = Infinity;
    for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (c.offsetParent === null) continue;
        const r = c.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.top < minCardTop) minCardTop = r.top;
    }
    if (minCardTop === Infinity) return candidatePanY;

    // 현재 실제 적용된 translateY 값 추출
    let currentTy = (typeof window.panY === 'number') ? window.panY : 0;
    const tr = window.getComputedStyle(wrapper).transform;
    if (tr && tr !== 'none') {
        const m = tr.match(/matrix\(([^)]+)\)/);
        if (m && m[1]) {
            const parts = m[1].split(',').map(v => parseFloat(v.trim()));
            if (parts.length >= 6 && !isNaN(parts[5])) currentTy = parts[5];
        }
    }

    // 상단 헤더 바로 아래 + 28px 여백을 상단 한계선으로 설정
    const headerEl = document.querySelector('header, .header, .top-bar, .top-header-bar');
    const ceilingY = (headerEl && headerEl.getBoundingClientRect().bottom > 0)
        ? headerEl.getBoundingClientRect().bottom + 28
        : 84;

    const maxPanY = currentTy + (ceilingY - minCardTop);
    return Math.min(candidatePanY, maxPanY);
};

function initCanvasDrag() {
    const canvas = document.getElementById('canvas-container') || document.querySelector('.canvas-container') || document.querySelector('main') || document.body;
    let isClickCandidate = false, startX = 0, startY = 0;

    canvas.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.widget, .node-card, .zoom-controls, .top-header-bar, button, input, select, .left-panel, aside, .settings-menu, .modal')) return;
        isDraggingCanvas = true;
        isClickCandidate = true;
        startX = e.clientX; startY = e.clientY;
        canvasDragStartX = e.clientX - (window.panX || 0);
        canvasDragStartY = e.clientY - (window.panY || 0);
        canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('pointermove', (e) => {
        if (!isDraggingCanvas) return;
        if (Math.abs(e.clientX - startX) > 5 || Math.abs(e.clientY - startY) > 5) isClickCandidate = false;
        e.preventDefault();
        window.panX = e.clientX - canvasDragStartX;
        const rawPanY = e.clientY - canvasDragStartY;
        window.panY = window.clampPanYToTopBoundary(rawPanY);
        // 상단 한계선에 닿았을 때 기준점 보정 (다시 위로 드래그 시 즉시 반응)
        if (window.panY !== rawPanY) {
            canvasDragStartY = e.clientY - window.panY;
        }
        const wrapper = document.getElementById('tree-wrapper');
        if (wrapper) wrapper.style.setProperty('transform', `translate(${window.panX}px, ${window.panY}px) scale(${window.scale})`, 'important');
    });

    window.addEventListener('pointerup', () => {
        if (isDraggingCanvas && isClickCandidate && typeof window.closeAllWidgetsAndModals === 'function') {
            window.closeAllWidgetsAndModals();
        }
        isDraggingCanvas = false;
        isClickCandidate = false;
        if (canvas) canvas.style.cursor = '';
    });
}

window.toggleFullScreen = function() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else if (document.exitFullscreen) document.exitFullscreen();
};

window.closeAllWidgetsAndModals = function() {
    const settingsMenu = document.getElementById('settingsDropdown') || document.getElementById('settingsMenu') || document.querySelector('.settings-menu');
    if (settingsMenu) settingsMenu.style.display = 'none';

    const perfW = document.getElementById('perfWidget');
    if (perfW && window.getComputedStyle(perfW).display !== 'none') {
        const isClosed = perfW.classList.contains('closed') || perfW.getAttribute('data-minimized') === 'true';
        if (!isClosed) window.setPerfSidebarState(true);
    }
};

window.setPerfSidebarState = function(shouldClose) {
    const perfW = document.getElementById('perfWidget');
    if (!perfW) return;

    const icon = document.getElementById('perf-toggle-icon');
    const txt = document.getElementById('perf-toggle-text');
    const body = perfW.querySelector('.widget-body');
    const resizer = document.getElementById('perf-resizer');

    perfW.style.setProperty('transition', 'height 0.35s cubic-bezier(0.4, 0, 0.2, 1)', 'important');

    if (shouldClose) {
        const currentH = perfW.getBoundingClientRect().height;
        if (currentH > 60) perfW.setAttribute('data-orig-height', `${currentH}px`);
        perfW.classList.add('closed');
        perfW.setAttribute('data-minimized', 'true');
        perfW.style.setProperty('height', '48px', 'important');
        if (body) body.style.setProperty('display', 'none', 'important');
        if (resizer) resizer.style.setProperty('display', 'none', 'important');
        if (icon) icon.style.transform = 'rotate(180deg)';
        if (txt) txt.innerText = '펼치기';
    } else {
        const origH = perfW.getAttribute('data-orig-height') || '350px';
        perfW.classList.remove('closed');
        perfW.removeAttribute('data-minimized');
        perfW.style.setProperty('height', origH, 'important');
        if (body) body.style.setProperty('display', 'block', 'important');
        if (resizer) resizer.style.setProperty('display', 'block', 'important');
        if (icon) icon.style.transform = 'rotate(0deg)';
        if (txt) txt.innerText = '접기';
    }
};

window.togglePerfSidebar = function(e) {
    if (e && e.target && e.target.closest('input, label, .icon-btn-mac')) return;
    const perfW = document.getElementById('perfWidget');
    if (!perfW) return;
    const isClosed = perfW.classList.contains('closed') || perfW.getAttribute('data-minimized') === 'true' || perfW.getBoundingClientRect().height <= 55;
    window.setPerfSidebarState(!isClosed);
};

window.toggleSalesSidebar = function(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const salesW = document.getElementById('salesWidget');
    if (!salesW) return;
    salesW.style.removeProperty('transform');
    const isClosed = salesW.classList.toggle('closed');
    const perfW = document.getElementById('perfWidget');
    if (perfW) perfW.style.setProperty('left', isClosed ? '0px' : '330px', 'important');
    setTimeout(() => { if (typeof window.centerRootNode === 'function') window.centerRootNode(); }, 310);
};

// ============================================================================
// [15] 노드 클릭/더블클릭 통합 제어 및 회원정보 편집·삭제 모달 로직
// ============================================================================
window.executeNodeSingleClick = async function(id) {
    const modal = document.getElementById('addPartnerModal');
    if (modal && window.getComputedStyle(modal).display !== 'none') {
        const sponInput = document.getElementById('m-spon-id');
        if (sponInput) sponInput.value = window.findMemberNode(id) ? window.findMemberNode(id).id : id;
        window.addPartnerState.sponsorId = sponInput ? sponInput.value : id;
        if (typeof window.updateModalCodeByPos === 'function') window.updateModalCodeByPos();
        return;
    }

    if (window.searchedHighlightIds && window.searchedHighlightIds.size > 0) window.searchedHighlightIds.clear();

    window.currentSelectedId = id;
    let member = window.findMemberNode(id);
    const memberId = member ? member.id : id;

    if (window.treeMode !== 'recommender' && typeof window.computeDynamicCodes === 'function') {
        window.computeDynamicCodes(memberId);
        document.querySelectorAll('.node-card').forEach(el => {
            const cId = el.id.replace(/^card_/, '');
            const codeDiv = el.querySelector('.t-code');
            if (codeDiv && typeof window.getDynamicCode === 'function') codeDiv.innerText = window.getDynamicCode(cId);
        });
    }

    if (typeof window.updateHeaderLineCount === 'function') window.updateHeaderLineCount(memberId);

    const perfName = document.getElementById('perf-target-name');
    if (perfName) perfName.innerText = `(${member ? member.name : id} / ${memberId})`;
    const salesName = document.getElementById('sales-target-name');
    if (salesName) salesName.innerText = `${member ? member.name : id} (${memberId})`;

    if (typeof window.applyCardHighlights === 'function') window.applyCardHighlights();
    if (typeof window.loadMemberSales === 'function') await window.loadMemberSales(memberId);
    if (typeof window.calculateLocalPerformance === 'function') window.calculateLocalPerformance(memberId);
};

window.handleNodeClickLogic = function(id) {
    if (!id) return;
    if (window.cardClickTimer) { clearTimeout(window.cardClickTimer); window.cardClickTimer = null; }
    window.cardClickTimer = setTimeout(async () => {
        window.cardClickTimer = null;
        await window.executeNodeSingleClick(id);
    }, 220);
};

window.initMemberEditModal = function() {
    if (document.getElementById('memberEditModal')) return;

    const modalHTML = `
        <div id="memberEditModal" class="widget modal" style="display: none; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 480px; max-height: 88vh; background: #1f2937; border: 1px solid #4b5563; border-radius: 10px; color: #fff; z-index: 100000; box-shadow: 0 20px 50px rgba(0,0,0,0.85); overflow: hidden; flex-direction: column;">
            <div class="widget-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #111827; border-bottom: 1px solid #374151; cursor: default;">
                <div style="display: flex; align-items: center; gap: 8px; font-weight: bold; font-size: 13.5px; color: #60a5fa;">
                    <span>✏️</span><span>회원 DB 전체 정보 편집 및 관리</span>
                </div>
                <button class="icon-btn-mac close" onclick="window.closeMemberEditModal()" title="닫기">✕</button>
            </div>
            <div style="padding: 16px; overflow-y: auto; max-height: calc(88vh - 110px); display: flex; flex-direction: column; gap: 12px; font-size: 12px;">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div><label style="display: block; color: #9ca3af; margin-bottom: 4px; font-size: 11px;">회원 ID (더블클릭 시 잠금해제)</label><input type="text" id="edit-m-id" readonly style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #374151; color: #9ca3af; border-radius: 4px; font-weight: bold;"></div>
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">회원 이름 (name) *</label><input type="text" id="edit-m-name" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px; font-weight: bold;"></div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div>
                        <label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">직급 (rank)</label>
                        <select id="edit-m-rank" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;">
                            <option value="GUEST">GUEST</option><option value="MEMBER">MEMBER</option><option value="MANIA">MANIA</option><option value="DIRECTOR">DIRECTOR</option><option value="EMERALD">EMERALD</option><option value="DIAMOND">DIAMOND</option><option value="GREEN DIAMOND">GREEN DIAMOND</option><option value="BLUE DIAMOND">BLUE DIAMOND</option><option value="RED DIAMOND">RED DIAMOND</option><option value="CROWN">CROWN</option>
                        </select>
                    </div>
                    <div>
                        <label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">회원 구분</label>
                        <select id="edit-m-type" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;">
                            <option value="사업자">사업자</option><option value="소비자">소비자</option><option value="복제">복제</option>
                        </select>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">후원인 ID (parent_id)</label><input type="text" id="edit-m-sponid" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;"></div>
                    <div>
                        <label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">배치 라인 (position)</label>
                        <select id="edit-m-pos" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;">
                            <option value="left">A라인 (좌측)</option><option value="right">B라인 (우측)</option><option value="root">최상위 (Root)</option>
                        </select>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">추천인 ID</label><input type="text" id="edit-m-recid" oninput="window.autoFillRecommenderName(this.value)" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;"></div>
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">추천인 이름</label><input type="text" id="edit-m-recname" style="width: 100%; box-sizing: border-box; padding: 7px 8px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px;"></div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;">
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">가입일</label><input type="text" id="edit-m-joindate" onblur="window.formatDateMMDD(this)" style="width: 100%; box-sizing: border-box; padding: 7px 6px; background: #111827; border: 1px solid #4b5563; color: #fff; border-radius: 4px; text-align: center;"></div>
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">최초매출일</label><input type="text" id="edit-m-firstsales" onblur="window.formatDateMMDD(this)" style="width: 100%; box-sizing: border-box; padding: 7px 6px; background: #111827; border: 1px solid #4b5563; color: #60a5fa; font-weight: bold; border-radius: 4px; text-align: center;"></div>
                    <div><label style="display: block; color: #d1d5db; margin-bottom: 4px; font-size: 11px;">최종매출일</label><input type="text" id="edit-m-lastsales" onblur="window.formatDateMMDD(this)" style="width: 100%; box-sizing: border-box; padding: 7px 6px; background: #111827; border: 1px solid #4b5563; color: #10b981; font-weight: bold; border-radius: 4px; text-align: center;"></div>
                </div>
                <div id="edit-m-extra-section" style="display: none; flex-direction: column; gap: 8px;"><div id="edit-m-extra-fields" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;"></div></div>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #111827; border-top: 1px solid #374151;">
                <button onclick="window.deleteMemberFromModal()" style="padding: 7px 14px; background: #ef4444; color: #fff; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; font-size: 12px;">🗑️ 회원 삭제</button>
                <div style="display: flex; gap: 8px;">
                    <button onclick="window.closeMemberEditModal()" style="padding: 7px 14px; background: #374151; color: #d1d5db; border: 1px solid #4b5563; border-radius: 4px; cursor: pointer; font-size: 12px;">취소</button>
                    <button onclick="window.saveMemberEditFromModal()" style="padding: 7px 16px; background: #3b82f6; color: #fff; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; font-size: 12px;">💾 저장</button>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
};

window.autoFillRecommenderName = function(val) {
    const recNameEl = document.getElementById('edit-m-recname');
    if (!recNameEl) return;
    const cleanVal = String(val || '').trim();
    if (!cleanVal) { recNameEl.value = ''; return; }
    const recNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(cleanVal) : null;
    if (recNode && recNode.name) recNameEl.value = recNode.name;
};

window.findParentAndPosition = function(targetId) {
    let result = { parentNode: null, position: 'root' };
    if (!targetId || !window.treeData) return result;
    if (window.isSameMemberId(window.treeData.id, targetId)) return result;

    const visited = new Set();
    function searchParent(curr) {
        if (!curr || !curr.id || result.parentNode) return;
        const key = String(curr.id).trim().toUpperCase();
        if (visited.has(key)) return;
        visited.add(key);

        const leftNode = curr.left ? (typeof curr.left === 'object' ? curr.left : window.findMemberNode(curr.left)) : null;
        const rightNode = curr.right ? (typeof curr.right === 'object' ? curr.right : window.findMemberNode(curr.right)) : null;

        if (leftNode && window.isSameMemberId(leftNode.id || curr.left, targetId)) {
            result = { parentNode: curr, position: 'left' };
            return;
        }
        if (rightNode && window.isSameMemberId(rightNode.id || curr.right, targetId)) {
            result = { parentNode: curr, position: 'right' };
            return;
        }
        if (leftNode) searchParent(leftNode);
        if (rightNode) searchParent(rightNode);
    }

    searchParent(window.treeData);
    return result;
};

window.openEditMemberModal = async function(memberId) {
    window.initMemberEditModal();
    const node = typeof window.findMemberNode === 'function' ? window.findMemberNode(memberId) : null;
    if (!node) return;
    const modal = document.getElementById('memberEditModal');
    if (!modal) return;

    const idEl = document.getElementById('edit-m-id');
    idEl.value = node.id || node.member_id || '';
    idEl.dataset.originalId = idEl.value;
    document.getElementById('edit-m-name').value = node.name || node.member_name || '';

    const rankEl = document.getElementById('edit-m-rank');
    const nodeRank = (node.rank || node.rank_name || 'GUEST').toUpperCase();
    if (rankEl) rankEl.value = nodeRank;

    const typeEl = document.getElementById('edit-m-type');
    if (typeEl) typeEl.value = node.type || node.member_type || '사업자';

    const parentInfo = window.findParentAndPosition(node.id);
    const sponId = (parentInfo.parentNode ? parentInfo.parentNode.id : '') || node.parent_id || '';
    let posVal = parentInfo.position;
    if (posVal === 'root' && sponId) {
        const rawPos = String(node.position || '').toLowerCase();
        posVal = (rawPos.includes('right') || rawPos.includes('b')) ? 'right' : 'left';
    }
    document.getElementById('edit-m-sponid').value = sponId;
    const posEl = document.getElementById('edit-m-pos');
    if (posEl) posEl.value = posVal;

    const recId = node.recId || node.recommender_id || '';
    let recName = node.recName || node.recommender_name || '';
    if (!recName && recId) {
        const rNode = window.findMemberNode(recId);
        if (rNode) recName = rNode.name || '';
    }
    document.getElementById('edit-m-recid').value = recId;
    document.getElementById('edit-m-recname').value = recName;

    const rawJoin = node.joinDate || node.join_date || '';
    const joinDate = (rawJoin && rawJoin !== '-') ? window.cleanDateStr(rawJoin) : '';
    const histDates = window.getSalesDatesFromHistory(node.id, joinDate);

    document.getElementById('edit-m-joindate').value = joinDate;
    document.getElementById('edit-m-firstsales').value = histDates.first || joinDate;
    document.getElementById('edit-m-lastsales').value = histDates.last || joinDate;

    modal.style.setProperty('display', 'flex', 'important');
};

window.handleNodeDblClickLogic = function(e, id) {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    if (window.cardClickTimer) { clearTimeout(window.cardClickTimer); window.cardClickTimer = null; }
    window.openEditMemberModal(id);
};

window.closeMemberEditModal = function() {
    const modal = document.getElementById('memberEditModal');
    if (modal) modal.style.setProperty('display', 'none', 'important');
};
window.closeEditMemberModal = window.closeMemberEditModal;

window.reRenderTreeKeepViewport = function() {
    const savedPanX = window.panX;
    const savedPanY = window.panY;
    const savedScale = window.scale;
    const origCenterFn = window.centerRootNode;

    window.centerRootNode = function() {};
    if (typeof window.renderTree === 'function') window.renderTree(false);

    setTimeout(() => {
        window.centerRootNode = origCenterFn;
        window.panX = savedPanX;
        window.panY = savedPanY;
        window.scale = savedScale;
        const wrapper = document.getElementById('tree-wrapper');
        if (wrapper) wrapper.style.setProperty('transform', `translate(${window.panX}px, ${window.panY}px) scale(${window.scale})`, 'important');
    }, 180);
};

window.saveMemberEditFromModal = async function() {
    const idEl = document.getElementById('edit-m-id');
    const newId = idEl?.value.trim();
    const origId = (idEl?.dataset.originalId || newId || '').trim();
    const name = document.getElementById('edit-m-name')?.value.trim();
    const rank = document.getElementById('edit-m-rank')?.value || 'GUEST';
    const type = document.getElementById('edit-m-type')?.value || '사업자';
    let sponId = document.getElementById('edit-m-sponid')?.value.trim();
    const pos = document.getElementById('edit-m-pos')?.value;
    let recId = document.getElementById('edit-m-recid')?.value.trim();
    let recName = document.getElementById('edit-m-recname')?.value.trim();

    const joinEl = document.getElementById('edit-m-joindate');
    const firstEl = document.getElementById('edit-m-firstsales');
    const lastEl = document.getElementById('edit-m-lastsales');
    if (joinEl) window.formatDateMMDD(joinEl, false);
    if (firstEl) window.formatDateMMDD(firstEl, false);
    if (lastEl) window.formatDateMMDD(lastEl, false);

    const joinDate = joinEl ? window.cleanDateStr(joinEl.value.trim()) : '';
    const firstSales = (firstEl && firstEl.value.trim()) ? window.cleanDateStr(firstEl.value.trim()) : joinDate;
    const lastSales = (lastEl && lastEl.value.trim()) ? window.cleanDateStr(lastEl.value.trim()) : joinDate;

    if (!newId || !name) return alert('회원 ID와 이름을 입력해 주세요.');

    const dbPos = (pos === 'right' || pos === 'B') ? 'B' : 'A';
    const finalParentId = (pos === 'root') ? null : (sponId || null);

    if (window.API_BASE) {
        try {
            await fetch(`${window.API_BASE}/api/member/${encodeURIComponent(origId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    originalId: origId, id: newId, newId: newId, member_id: newId,
                    name, rank, rank_name: rank, type, member_type: type,
                    parentId: finalParentId, parent_id: finalParentId, position: dbPos,
                    recId, recommender_id: recId, recName, recommender_name: recName,
                    joinDate, join_date: joinDate, firstSales, first_sales_date: firstSales, lastSales, last_sales_date: lastSales
                })
            });
        } catch (err) {}
    }

    window.closeMemberEditModal();
    if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
};

window.deleteMemberFromModal = async function() {
    const id = document.getElementById('edit-m-id')?.value.trim();
    if (!id) return;
    if (!confirm(`'${id}' 회원을 삭제하시겠습니까?`)) return;

    if (window.API_BASE) {
        try {
            await fetch(`${window.API_BASE}/api/member/${encodeURIComponent(id)}`, { method: 'DELETE' });
        } catch (err) {}
    }
    window.closeMemberEditModal();
    if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
};

// ============================================================================
// [16] 앱 초기 부팅 및 새로고침 시 좌측/하단 패널 강제 접힘 세팅
// ============================================================================
function initApp() {
    const settingsMenu = document.getElementById('settingsDropdown') || document.getElementById('settingsMenu') || document.querySelector('.settings-menu');
    if (settingsMenu) settingsMenu.style.setProperty('display', 'none', 'important');

    if (!document.getElementById('panels-collapse-fix-css')) {
        const fixStyle = document.createElement('style');
        fixStyle.id = 'panels-collapse-fix-css';
        fixStyle.innerHTML = `
            #salesWidget.closed, .sales-panel.closed, aside.closed { transform: translateX(-100%) !important; }
            #salesWidget.closed .widget-body, .sales-panel.closed .widget-body { display: none !important; }
        `;
        document.head.appendChild(fixStyle);
    }

    if (typeof window.initPartnerModal === 'function') window.initPartnerModal();
    if (typeof window.initFilterWidget === 'function') window.initFilterWidget();
    if (typeof window.initMemberEditModal === 'function') window.initMemberEditModal();
    if (typeof window.ensureSalesPanelCRUDLayout === 'function') window.ensureSalesPanelCRUDLayout();

    const salesW = document.getElementById('salesWidget') || window.getSmartLeftPanel();
    if (salesW) {
        salesW.classList.add('closed');
        salesW.setAttribute('data-init-collapsed', 'true');
        salesW.style.setProperty('transform', 'translateX(-100%)', 'important');
    }

    if (typeof window.setPerfSidebarState === 'function') window.setPerfSidebarState(true);
    const perfW = document.getElementById('perfWidget');
    if (perfW) perfW.style.setProperty('left', '0px', 'important');

    if (typeof window.reorganizePopupSettingsCategory === 'function') window.reorganizePopupSettingsCategory();

    initCanvasDrag();
    if (typeof window.fetchTreeData === 'function') window.fetchTreeData(true);
}

window.initApp = initApp;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();

// ============================================================================
// [17] 시뮬레이터 본체 데이터 가로채기(Hook) 및 내비게이터 팝업 연동
// ============================================================================
(function applySafeNavigatorAndBadgePatch() {
    window.forceOpenBizNavPopup = function() {
        if (window.bizNavPopupWindow && !window.bizNavPopupWindow.closed) {
            window.bizNavPopupWindow.focus();
            if (typeof window.renderBusinessNavigator === 'function') {
                window.renderBusinessNavigator(window.currentSelectedId, window.bizNavPopupWindow.document);
            }
            return;
        }

        const w = parseInt(localStorage.getItem('bs_biz_nav_popup_w') || '680', 10) || 680;
        const h = parseInt(localStorage.getItem('bs_biz_nav_popup_h') || '760', 10) || 760;
        const popup = window.open('', 'BizNavigatorPopup', `width=${w},height=${h},left=100,top=70,resizable=yes,scrollbars=yes`);
        if (!popup) return;
        window.bizNavPopupWindow = popup;

        const doc = popup.document;
        doc.open();
        doc.write(`
            <!DOCTYPE html>
            <html lang="ko">
            <head>
                <meta charset="UTF-8">
                <title>🧭 비지네스 내비게이터</title>
                <style>
                    * { box-sizing: border-box; }
                    body { margin: 0; padding: 0; background: #111827; color: #f9fafb; font-family: 'Pretendard', sans-serif; font-size: 12.5px; }
                    .popup-header { position: sticky; top: 0; z-index: 100; display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: #1f2937; border-bottom: 1px solid #374151; }
                    .popup-body { padding: 16px; }
                </style>
            </head>
            <body>
                <div class="popup-header">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span style="font-size:16px;">🧭</span>
                        <strong style="font-size:14px; color:#fff;">비지네스 내비게이터 (승급 & 품위유지 가이드)</strong>
                        <span id="bizNavTargetBadge" style="font-size:12.5px; color:#60a5fa; font-weight:bold;"></span>
                    </div>
                    <button type="button" id="btn-nav-close" style="background:#374151; border:1px solid #4b5563; color:#e5e7eb; padding:4px 10px; border-radius:4px; font-size:11.5px; font-weight:bold; cursor:pointer;">창 닫기 ✕</button>
                </div>
                <div id="bizNavBody" class="popup-body">데이터를 불러오는 중입니다...</div>
            </body>
            </html>
        `);
        doc.close();

        const closeBtn = doc.getElementById('btn-nav-close');
        if (closeBtn) closeBtn.addEventListener('click', () => popup.close());

        setTimeout(() => {
            if (typeof window.renderBusinessNavigator === 'function') {
                window.renderBusinessNavigator(window.currentSelectedId, doc);
            }
        }, 120);
    };

    window.openBizNavigatorPopupWindow = window.forceOpenBizNavPopup;
    window.toggleBizNavigator = function(forceShow) {
        const isOpen = Boolean(window.bizNavPopupWindow && !window.bizNavPopupWindow.closed);
        const shouldOpen = (forceShow !== undefined) ? Boolean(forceShow) : !isOpen;
        if (shouldOpen) window.forceOpenBizNavPopup();
        else if (isOpen) {
            window.bizNavPopupWindow.close();
            window.bizNavPopupWindow = null;
        }
    };

    window.renderBusinessNavigator = async function(targetMemberId, optDoc = null) {
        const popup = window.bizNavPopupWindow;
        const pDoc = optDoc || ((popup && !popup.closed) ? popup.document : document);
        if (!pDoc) return;
        const bodyEl = pDoc.getElementById('bizNavBody');
        const badgeEl = pDoc.getElementById('bizNavTargetBadge');
        if (!bodyEl) return;

        if (typeof window.loadDbCompensationRates === 'function') await window.loadDbCompensationRates();

        const defaultRoot = window.getAbsoluteTopRoot();
        let targetId = targetMemberId || window.currentSelectedId || (defaultRoot ? defaultRoot.id : 'VK-1199464');
        const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(targetId) : null;
        if (!mNode) {
            bodyEl.innerHTML = `<div style="padding:30px; text-align:center; color:#9ca3af;">회원 정보를 찾을 수 없습니다. (${targetId})</div>`;
            return;
        }

        if (badgeEl) badgeEl.innerHTML = `[${mNode.name || mNode.id} (<b style="color:#fff;">${mNode.id}</b>)]`;

        const currRank = String(mNode.rank || mNode.rank_name || 'GUEST').toUpperCase();
        const currLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(currRank) : 0;
        const dbRanks = Array.isArray(window.dbRanksSorted) ? window.dbRanksSorted : [];
        const nextRank = dbRanks.find(r => Number(r.rank_level || 0) > currLevel && Number(r.minor_leg_pv || 0) > 0) || { rank_name: 'DIRECTOR', minor_leg_pv: 2100000 };
        const reqMinorPV = Number(nextRank.minor_leg_pv || 2100000);

        const { setA, setB } = window.getSublinePartnerSets(mNode);
        const allSales = window.allSalesData || window.integrated_sales_history || [];
        let aTotalPV = 0, bTotalPV = 0;

        allSales.forEach(s => {
            if (!s) return;
            const sNorm = String(s.member_id || s.memberId || '').trim().toLowerCase().replace(/^v[kj]-?/, '');
            const pv = window.parseCommaNumber(s.pv || s.sales_pv || 0);
            if (pv <= 0) return;
            if (setA.has(sNorm)) aTotalPV += pv;
            else if (setB.has(sNorm)) bTotalPV += pv;
        });

        const minorPV = Math.min(aTotalPV, bTotalPV);
        const promoPct = reqMinorPV > 0 ? Math.floor((minorPV / reqMinorPV) * 100) : 0;

        bodyEl.innerHTML = `
            <div style="background:#1f2937; border:1px solid #374151; border-radius:8px; padding:14px; margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid #374151;">
                    <div>
                        <span style="font-size:12px; color:#9ca3af;">승급 목표</span>
                        <div style="font-size:15px; font-weight:bold; color:#fff; margin-top:2px;">${currRank} ➔ ${nextRank.rank_name}</div>
                    </div>
                    <div style="text-align:right;">
                        <span style="font-size:11px; color:#9ca3af;">소실적 PV 달성률</span>
                        <div style="font-size:18px; font-weight:bold; color:#60a5fa;">${promoPct}%</div>
                    </div>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; text-align:center;">
                    <div style="background:#111827; border:1px solid #374151; border-radius:6px; padding:10px;">
                        <div style="color:#9ca3af; font-size:11px;">좌측(A) 누적 PV</div>
                        <div style="color:#fff; font-weight:bold; font-size:14px; margin-top:4px;">${aTotalPV.toLocaleString('ko-KR')} PV</div>
                    </div>
                    <div style="background:#111827; border:1px solid #374151; border-radius:6px; padding:10px;">
                        <div style="color:#9ca3af; font-size:11px;">우측(B) 누적 PV</div>
                        <div style="color:#fff; font-weight:bold; font-size:14px; margin-top:4px;">${bTotalPV.toLocaleString('ko-KR')} PV</div>
                    </div>
                </div>
            </div>
        `;
    };
})();

// ============================================================================
// [18] 상단 헤더 AI 전략 어드바이저 & 로컬 전용 GitHub 원클릭 업로드 버튼
// ============================================================================
(function initHeaderAIAndGitHubButtons() {
    if (window._headerCustomBtnsInitialized) return;
    window._headerCustomBtnsInitialized = true;

    const isLocalEnv = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost' || window.location.hostname === '');

    function setupHeaderButtons() {
        let aiBtn = document.getElementById('customAiAdvisorBtn');
        const headerEl = document.querySelector('header, .header, .top-bar');
        if (!headerEl) return;

        if (!aiBtn) {
            aiBtn = document.createElement('button');
            aiBtn.id = 'customAiAdvisorBtn';
            aiBtn.type = 'button';
            aiBtn.title = 'AI 어드바이저';
            aiBtn.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; margin-left:4px; background:transparent; color:#9ca3af; border:1px solid transparent; border-radius:6px; cursor:pointer;';
            aiBtn.innerHTML = '✨';
            aiBtn.onclick = (e) => {
                e.preventDefault(); e.stopPropagation();
                if (typeof window.openAIAdvisorPopupWindow === 'function') window.openAIAdvisorPopupWindow();
            };
            headerEl.appendChild(aiBtn);
        }

        if (isLocalEnv && aiBtn.parentNode && !document.getElementById('oneClickGithubBtn')) {
            const ghBtn = document.createElement('button');
            ghBtn.id = 'oneClickGithubBtn';
            ghBtn.type = 'button';
            ghBtn.title = 'GitHub 원클릭 업로드';
            ghBtn.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; margin-left:4px; background:transparent; color:#9ca3af; border:1px solid transparent; border-radius:6px; cursor:pointer;';
            ghBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/></svg>`;

            ghBtn.addEventListener('click', async (e) => {
                e.preventDefault(); e.stopPropagation();
                const defaultMemo = typeof window.getGitDefaultMemoTimeStr === 'function' ? window.getGitDefaultMemoTimeStr() : '';
                const memo = prompt('GitHub에 업로드할 작업 메모를 입력하세요:', defaultMemo);
                if (memo === null) return;

                ghBtn.disabled = true;
                try {
                    const response = await fetch(`${window.API_BASE}/api/git-push`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ message: memo.trim() || undefined })
                    });
                    const result = await response.json();
                    if (!response.ok || !result.success) throw new Error(result.message || '업로드 실패');
                    alert(`✅ [GitHub 통합 업로드 완료]\n\n${result.message}`);
                } catch (err) {
                    alert(`❌ [GitHub 업로드 오류]\n${err.message}`);
                } finally {
                    ghBtn.disabled = false;
                }
            });

            aiBtn.parentNode.appendChild(ghBtn);
        }
    }

    setTimeout(setupHeaderButtons, 250);
})();

// ============================================================================
// [19] 관리자 로그인 보안 게이트 (프론트엔드 비밀번호 평문 노출 제거 & 서버 인증 전용)
// ============================================================================
(function forceInitLoginSecurityGate() {
    if (window._bsLoginGateMounted) return;
    window._bsLoginGateMounted = true;

    const TOKEN_KEY = 'BS_AUTH_TOKEN_V3';

    window.logoutSimulator = function() {
        if (!confirm('시뮬레이터에서 로그아웃하시겠습니까?')) return;
        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(TOKEN_KEY);
        window.location.reload();
    };

    function mountLogoutBtn() {
        if (document.getElementById('bsLogoutBtn')) return;
        const aiBtn = document.getElementById('customAiAdvisorBtn');
        const headerContainer = (aiBtn && aiBtn.parentNode) || document.querySelector('header, .header, .top-bar');
        if (!headerContainer) return;

        const btn = document.createElement('button');
        btn.id = 'bsLogoutBtn';
        btn.type = 'button';
        btn.title = '로그아웃';
        btn.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; margin-left:4px; background:transparent; color:#f87171; border:1px solid transparent; border-radius:6px; cursor:pointer;';
        btn.innerHTML = '🔒';
        btn.onclick = window.logoutSimulator;
        headerContainer.appendChild(btn);
    }

    setTimeout(mountLogoutBtn, 500);
})();

// ============================================================================
// [20] 모바일 & 태블릿 반응형 레이아웃 및 컴팩트 헤더 정렬
// ============================================================================
(function initResponsiveAndCompactHeaderV20() {
    window.updateHeaderLineCount = function(selectedId) {
        const badgeEl = document.getElementById('header-line-count');
        if (!badgeEl) return;

        const targetId = selectedId || window.currentSelectedId;
        let baseNode = targetId && typeof window.findMemberNode === 'function' ? window.findMemberNode(targetId) : (typeof window.getAbsoluteTopRoot === 'function' ? window.getAbsoluteTopRoot() : null);
        if (!baseNode && typeof window.getAbsoluteTopRoot === 'function') baseNode = window.getAbsoluteTopRoot();

        if (!baseNode) {
            badgeEl.innerHTML = `<span style="color:#9ca3af;">데이터 없음</span>`;
            return;
        }

        const baseName = baseNode.name || baseNode.id;
        const visitedA = new Set();
        const visitedB = new Set();

        function countBranchNodes(node, visitedSet) {
            if (!node || !node.id) return 0;
            let key = String(node.id).trim().toUpperCase();
            if (visitedSet.has(key)) return 0;
            visitedSet.add(key);

            let count = 1;
            let leftChild = node.left ? (typeof node.left === 'object' ? node.left : window.findMemberNode(node.left)) : null;
            let rightChild = node.right ? (typeof node.right === 'object' ? node.right : window.findMemberNode(node.right)) : null;
            if (leftChild) count += countBranchNodes(leftChild, visitedSet);
            if (rightChild) count += countBranchNodes(rightChild, visitedSet);
            return count;
        }

        let leftRoot = baseNode.left ? (typeof baseNode.left === 'object' ? baseNode.left : window.findMemberNode(baseNode.left)) : null;
        let rightRoot = baseNode.right ? (typeof baseNode.right === 'object' ? baseNode.right : window.findMemberNode(baseNode.right)) : null;

        const aCount = leftRoot ? countBranchNodes(leftRoot, visitedA) : 0;
        const bCount = rightRoot ? countBranchNodes(rightRoot, visitedB) : 0;
        const totalSub = aCount + bCount;

        badgeEl.innerHTML = `
            <b style="color:#fff;">${baseName}</b>
            <span style="color:#60a5fa; font-weight:bold; margin-left:5px;">A:${aCount.toLocaleString()}</span>
            <span style="color:#6b7280; margin:0 3px;">/</span>
            <span style="color:#f59e0b; font-weight:bold;">B:${bCount.toLocaleString()}</span>
            <span style="color:#9ca3af; font-size:11px; margin-left:3px;">(Total ${totalSub.toLocaleString()})</span>
        `;
    };
})();

// ============================================================================
// [21] 🔀 가상모드: 최상단 기준 파트너(Root) 스위치 전환, 카드 직접 클릭 픽커 & 히스토리 모달 복원
// ============================================================================
(function initCustomRootSwitchAndVirtualModeV21() {
    if (window._bsCustomRootSwitchRestoredV21) return;
    window._bsCustomRootSwitchRestoredV21 = true;

    const STORAGE_ROOT_KEY = 'bs_saved_custom_root_id';
    const STORAGE_HISTORY_KEY = 'bs_recent_root_history';

    window.isRootCardPickMode = false;

    // 혹시 이전에 VJ-002 등이 잘못 저장되어 있었다면 정리
    try {
        const saved = localStorage.getItem(STORAGE_ROOT_KEY) ? localStorage.getItem(STORAGE_ROOT_KEY) : '';
        if (/^VJ-00[2-9]$/i.test(saved)) {
            localStorage.removeItem(STORAGE_ROOT_KEY);
        }
    } catch (e) {}

    function normId(val) {
        if (!val) return '';
        let s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        return String(s).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function injectSubtreeCleanConnectorCSS() {
        if (document.getElementById('bs-subtree-clean-connector-css')) return;
        const st = document.createElement('style');
        st.id = 'bs-subtree-clean-connector-css';
        st.textContent = [
            '[data-bs-root-unwrapped="1"]::before, [data-bs-root-unwrapped="1"]::after { display: none !important; border: none !important; }',
            'body.bs-root-pick-active .node-card { cursor: pointer !important; outline: 2px dashed #60a5fa !important; outline-offset: 2px !important; }',
            'body.bs-root-pick-active .node-card:hover { outline: 3px solid #fbbf24 !important; transform: scale(1.06) !important; z-index: 999 !important; }'
        ].join('\n');
        document.head.appendChild(st);
    }

    function saveToRootHistory(memberNode) {
        if (!memberNode) return;
        const mId = memberNode.id ? memberNode.id : memberNode.member_id;
        if (!mId) return;

        let history = [];
        try {
            history = JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) ? localStorage.getItem(STORAGE_HISTORY_KEY) : '[]');
            if (!Array.isArray(history)) history = [];
        } catch (e) {
            history = [];
        }

        const entry = {
            id: mId,
            name: memberNode.name ? memberNode.name : (memberNode.member_name ? memberNode.member_name : '-'),
            rank: String(memberNode.rank ? memberNode.rank : (memberNode.rank_name ? memberNode.rank_name : 'GUEST')).toUpperCase(),
            memberType: memberNode.member_type ? memberNode.member_type : (memberNode.type ? memberNode.type : '사업자')
        };

        history = history.filter(function(item) { return normId(item.id) !== normId(entry.id); });
        history.unshift(entry);
        if (history.length > 8) history = history.slice(0, 8);
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    }

    function getRootHistory() {
        try {
            const parsed = JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) ? localStorage.getItem(STORAGE_HISTORY_KEY) : '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    // DOM 트리에서 선택한 카드의 서브트리(<li>)만 최상단으로 단독 분리하여 보여주는 가상모드 엔진
    window.isolateSubtreeInDOM = function(targetMemberId) {
        injectSubtreeCleanConnectorCSS();
        const treeRoot = document.getElementById('tree-root') ? document.getElementById('tree-root') : document.querySelector('.tree');
        if (!treeRoot) return false;

        treeRoot.querySelectorAll('[data-bs-root-hidden="1"]').forEach(function(el) {
            el.style.removeProperty('display');
            el.removeAttribute('data-bs-root-hidden');
        });
        treeRoot.querySelectorAll('[data-bs-root-unwrapped="1"]').forEach(function(el) {
            el.style.removeProperty('padding-top');
            el.removeAttribute('data-bs-root-unwrapped');
        });

        if (!targetMemberId) return true;

        const targetNorm = normId(targetMemberId);
        let targetCard = document.getElementById('card_' + targetMemberId);
        if (!targetCard) {
            document.querySelectorAll('.node-card[id^="card_"]').forEach(function(c) {
                if (normId(c.id.replace(/^card_/, '')) === targetNorm) {
                    targetCard = c;
                }
            });
        }
        if (!targetCard) return false;

        const targetLi = targetCard.closest('li');
        if (!targetLi) return false;

        let currLi = targetLi;
        while (currLi && currLi !== treeRoot && treeRoot.contains(currLi)) {
            const parentUl = currLi.parentElement;
            if (parentUl && parentUl.tagName === 'UL') {
                Array.from(parentUl.children).forEach(function(siblingLi) {
                    if (siblingLi !== currLi && siblingLi.tagName === 'LI') {
                        siblingLi.style.setProperty('display', 'none', 'important');
                        siblingLi.setAttribute('data-bs-root-hidden', '1');
                    }
                });

                parentUl.style.setProperty('padding-top', '0px', 'important');
                parentUl.setAttribute('data-bs-root-unwrapped', '1');

                const ancestorLi = parentUl.parentElement;
                if (ancestorLi && ancestorLi.tagName === 'LI' && treeRoot.contains(ancestorLi)) {
                    Array.from(ancestorLi.children).forEach(function(child) {
                        if (child !== parentUl) {
                            child.style.setProperty('display', 'none', 'important');
                            child.setAttribute('data-bs-root-hidden', '1');
                        }
                    });
                    ancestorLi.style.setProperty('padding-top', '0px', 'important');
                    ancestorLi.setAttribute('data-bs-root-unwrapped', '1');
                    currLi = ancestorLi;
                    continue;
                }
            }
            break;
        }

        targetLi.style.setProperty('padding-top', '0px', 'important');
        targetLi.setAttribute('data-bs-root-unwrapped', '1');
        return true;
    };

    window.centerSpecificCardAsRoot = function(targetCardEl) {
        const wrapper = document.getElementById('tree-wrapper') ? document.getElementById('tree-wrapper') : document.querySelector('.tree-wrapper');
        const container = document.getElementById('canvas-container') ? document.getElementById('canvas-container') : (wrapper ? wrapper.parentElement : null);
        const headerEl = document.querySelector('header, .header, .top-bar, .top-header-bar');
        if (!wrapper || !container || !targetCardEl) return;

        window.scale = window.innerWidth <= 640 ? 0.60 : (window.innerWidth <= 1024 ? 0.72 : 0.85);

        wrapper.style.setProperty('transform-origin', '0 0', 'important');
        wrapper.style.setProperty('transform', 'translate(0px, 0px) scale(1)', 'important');

        const wrapperRect = wrapper.getBoundingClientRect();
        const cardRect = targetCardEl.getBoundingClientRect();
        const headerBottom = headerEl ? Math.round(headerEl.getBoundingClientRect().bottom) : 56;

        const cardCenterX = (cardRect.left - wrapperRect.left) + (cardRect.width / 2);
        const cardTopY = (cardRect.top - wrapperRect.top);

        const containerWidth = container.clientWidth ? container.clientWidth : window.innerWidth;
        const desiredScreenTop = headerBottom + 28;
        const targetPanY = (desiredScreenTop - wrapperRect.top) - (cardTopY * window.scale);

        window.panX = Math.round((containerWidth / 2) - (cardCenterX * window.scale));
        window.panY = Math.round(targetPanY);

        wrapper.style.setProperty('transform', 'translate(' + window.panX + 'px, ' + window.panY + 'px) scale(' + window.scale + ')', 'important');
    };

    window.applyCustomTopRootPartner = function(memberId, resetToMaster) {
        window.toggleRootCardPickMode(false);

        const switchModal = document.getElementById('bs-root-switch-modal-overlay');
        if (switchModal) switchModal.remove();
        const dupModal = document.getElementById('bs-duplicate-partner-modal');
        if (dupModal) dupModal.remove();

        const masterNode = typeof window.getAbsoluteTopRoot === 'function' ? window.getAbsoluteTopRoot() : null;

        if (resetToMaster || !memberId || (masterNode && normId(masterNode.id) === normId(memberId))) {
            window.customTopRootId = null;
            localStorage.removeItem(STORAGE_ROOT_KEY);
            window.isolateSubtreeInDOM(null);

            const mId = masterNode ? masterNode.id : null;
            if (mId) {
                window.currentSelectedId = mId;
                const masterCard = document.getElementById('card_' + mId) ? document.getElementById('card_' + mId) : document.querySelector('.node-card');
                if (masterCard) window.centerSpecificCardAsRoot(masterCard);
                if (typeof window.updateHeaderLineCount === 'function') window.updateHeaderLineCount(mId);
            }
            if (typeof window.updateVirtualModeBtnState === 'function') window.updateVirtualModeBtnState();
            return;
        }

        const targetNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(memberId) : null;
        const canonicalId = targetNode ? (targetNode.id ? targetNode.id : memberId) : memberId;

        window.customTopRootId = canonicalId;
        window.currentSelectedId = canonicalId;
        localStorage.setItem(STORAGE_ROOT_KEY, canonicalId);

        if (targetNode) {
            saveToRootHistory(targetNode);
        }

        const isolated = window.isolateSubtreeInDOM(canonicalId);
        if (!isolated && typeof window.renderTree === 'function') {
            try { window.renderTree(); } catch (e) {}
            window.isolateSubtreeInDOM(canonicalId);
        }

        setTimeout(function() {
            window.isolateSubtreeInDOM(canonicalId);
            const targetNorm = normId(canonicalId);
            let targetCardEl = document.getElementById('card_' + canonicalId);
            if (!targetCardEl) {
                document.querySelectorAll('.node-card[id^="card_"]').forEach(function(c) {
                    if (normId(c.id.replace(/^card_/, '')) === targetNorm) targetCardEl = c;
                });
            }

            if (targetCardEl) {
                window.centerSpecificCardAsRoot(targetCardEl);
                window._bypassRootPickCapture = true;
                if (typeof window.executeNodeSingleClick === 'function') {
                    window.executeNodeSingleClick(canonicalId);
                }
                window._bypassRootPickCapture = false;
            }
            if (typeof window.updateHeaderLineCount === 'function') window.updateHeaderLineCount(canonicalId);
            if (typeof window.updateVirtualModeBtnState === 'function') window.updateVirtualModeBtnState();
        }, 60);
    };

    window.searchAndSelectTopRootPartner = function(rawQuery) {
        const q = String(rawQuery ? rawQuery : '').trim();
        if (!q) {
            window.applyCustomTopRootPartner(null, true);
            return;
        }

        const pool = typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : [];
        const qNorm = normId(q);
        const qLower = q.toLowerCase();

        const exactIdMatches = pool.filter(function(m) { return normId(m.id ? m.id : m.member_id) === qNorm; });
        if (exactIdMatches.length === 1) {
            window.applyCustomTopRootPartner(exactIdMatches[0].id ? exactIdMatches[0].id : exactIdMatches[0].member_id);
            return;
        }

        let matches = pool.filter(function(m) {
            const mName = String(m.name ? m.name : '').trim().toLowerCase();
            return mName === qLower;
        });

        if (matches.length === 0) {
            matches = pool.filter(function(m) {
                const mName = String(m.name ? m.name : '').trim().toLowerCase();
                const mId = String(m.id ? m.id : '').trim().toLowerCase();
                return mName.includes(qLower) ? true : (mId.includes(qLower) ? true : normId(mId).includes(qNorm));
            });
        }

        if (matches.length === 0) {
            window.alert('"' + q + '"에 해당하는 파트너(회원번호 또는 이름)를 찾을 수 없습니다.');
            return;
        }

        if (matches.length === 1) {
            window.applyCustomTopRootPartner(matches[0].id ? matches[0].id : matches[0].member_id);
            return;
        }

        window.openDuplicatePartnerSelectModal(matches, q);
    };

    window.openDuplicatePartnerSelectModal = function(candidates, keyword) {
        let overlay = document.getElementById('bs-duplicate-partner-modal');
        if (overlay) overlay.remove();

        overlay = document.createElement('div');
        overlay.id = 'bs-duplicate-partner-modal';
        overlay.style.cssText = 'position:fixed !important; top:0 !important; left:0 !important; width:100vw !important; height:100dvh !important; background:rgba(0,0,0,0.78) !important; z-index:2147483647 !important; display:flex !important; align-items:center !important; justify-content:center !important; padding:12px !important; box-sizing:border-box !important;';

        const rowsHtml = candidates.map(function(m) {
            const mId = m.id ? m.id : (m.member_id ? m.member_id : '-');
            const mName = m.name ? m.name : '-';
            const mRank = String(m.rank ? m.rank : 'GUEST').toUpperCase();
            const mType = m.type ? m.type : '사업자';
            return [
                '<tr onclick="window.applyCustomTopRootPartner(\'' + mId + '\')" style="border-bottom:1px solid #374151; cursor:pointer;">',
                '<td style="padding:10px 8px; text-align:center; font-weight:bold; color:#60a5fa;">' + mId + '</td>',
                '<td style="padding:10px 8px; text-align:center; font-weight:bold; color:#fff;">' + mName + '</td>',
                '<td style="padding:10px 8px; text-align:center;"><span style="background:#374151; color:#fbbf24; font-size:11px; font-weight:bold; padding:3px 7px; border-radius:4px;">' + mRank + '</span></td>',
                '<td style="padding:10px 8px; text-align:center; color:#d1d5db;">' + mType + '</td>',
                '<td style="padding:10px 8px; text-align:center;"><button type="button" style="background:#2563eb; border:1px solid #3b82f6; color:#fff; border-radius:4px; padding:4px 10px; font-size:11.5px; font-weight:bold; cursor:pointer;">선택</button></td>',
                '</tr>'
            ].join('');
        }).join('');

        overlay.innerHTML = [
            '<div onclick="event.stopPropagation()" style="width:min(540px, 95vw); max-height:84dvh; background:#1f2937; border:1px solid #4b5563; border-radius:10px; box-shadow:0 25px 60px rgba(0,0,0,0.9); display:flex; flex-direction:column; overflow:hidden; color:#fff;">',
            '<div style="display:flex; justify-content:space-between; align-items:center; padding:14px 16px; background:#111827; border-bottom:1px solid #374151;">',
            '<div><strong style="font-size:14.5px; color:#60a5fa;">👥 동명이인 / 복수 파트너 선택 (' + candidates.length + '명)</strong></div>',
            '<button type="button" onclick="document.getElementById(\'bs-duplicate-partner-modal\').remove()" style="background:#374151; border:1px solid #4b5563; color:#e5e7eb; border-radius:6px; padding:4px 10px; font-size:12px; font-weight:bold; cursor:pointer;">닫기 ✕</button>',
            '</div>',
            '<div style="overflow-y:auto; padding:12px;"><table style="width:100%; border-collapse:collapse; font-size:12.5px;">',
            '<thead><tr style="background:#111827; color:#9ca3af; border-bottom:2px solid #374151;"><th style="padding:9px 8px;">회원번호</th><th style="padding:9px 8px;">이름</th><th style="padding:9px 8px;">직급</th><th style="padding:9px 8px;">구분</th><th style="padding:9px 8px;">배치</th></tr></thead>',
            '<tbody>' + rowsHtml + '</tbody></table></div></div>'
        ].join('');

        overlay.addEventListener('click', function() { overlay.remove(); });
        document.body.appendChild(overlay);
    };

    window.toggleRootCardPickMode = function(forceState) {
        injectSubtreeCleanConnectorCSS();
        const nextState = (typeof forceState === 'boolean') ? forceState : !window.isRootCardPickMode;
        window.isRootCardPickMode = nextState;

        let banner = document.getElementById('bs-root-pick-banner');
        if (nextState) {
            document.body.classList.add('bs-root-pick-active');
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'bs-root-pick-banner';
                banner.style.cssText = 'position:fixed !important; top:72px !important; left:50% !important; transform:translateX(-50%) !important; background:linear-gradient(135deg, #2563eb, #1d4ed8) !important; border:1px solid #93c5fd !important; color:#ffffff !important; padding:8px 16px !important; border-radius:999px !important; font-size:12.5px !important; font-weight:bold !important; z-index:2147483640 !important; box-shadow:0 10px 25px rgba(0,0,0,0.75) !important; display:flex !important; align-items:center !important; gap:10px !important; white-space:nowrap !important;';
                banner.innerHTML = [
                    '<span>🎯 계보도에서 최상단에 배치할 카드를 클릭하세요</span>',
                    '<button type="button" onclick="window.openRootSwitchModal()" style="background:rgba(255,255,255,0.2); border:1px solid rgba(255,255,255,0.4); color:#fff; border-radius:99px; padding:2px 8px; font-size:11px; font-weight:bold; cursor:pointer;">검색/이전목록</button>',
                    '<button type="button" onclick="window.toggleRootCardPickMode(false)" style="background:#1e293b; border:1px solid #475569; color:#f87171; border-radius:99px; padding:2px 8px; font-size:11px; font-weight:bold; cursor:pointer;">취소 ✕</button>'
                ].join('');
                document.body.appendChild(banner);
            } else {
                banner.style.display = 'flex';
            }
        } else {
            document.body.classList.remove('bs-root-pick-active');
            if (banner) banner.style.display = 'none';
        }
        if (typeof window.updateVirtualModeBtnState === 'function') window.updateVirtualModeBtnState();
    };

    function handleCardPickIntercept(e) {
        if (!window.isRootCardPickMode || window._bypassRootPickCapture) return;
        const cardEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('.node-card') : null;
        if (!cardEl) return;

        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

        const memberId = cardEl.id ? cardEl.id.replace(/^card_/, '') : cardEl.getAttribute('data-member-id');
        if (memberId) {
            window.applyCustomTopRootPartner(memberId);
        }
    }

    window.addEventListener('pointerup', handleCardPickIntercept, true);
    window.addEventListener('click', handleCardPickIntercept, true);

    // 🌟 가상모드(최상단 기준 카드 스위치) 메인 모달 오픈 함수
    window.openRootSwitchModal = function(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }

        let overlay = document.getElementById('bs-root-switch-modal-overlay');
        if (overlay) overlay.remove();

        const currentRootId = window.customTopRootId ? window.customTopRootId : localStorage.getItem(STORAGE_ROOT_KEY);
        const history = getRootHistory();

        const historyChipsHtml = history.length > 0
            ? history.map(function(h) {
                const isCurr = currentRootId && normId(currentRootId) === normId(h.id);
                const bg = isCurr ? 'rgba(37, 99, 235, 0.25)' : '#111827';
                const border = isCurr ? '#3b82f6' : '#374151';
                const statusColor = isCurr ? '#60a5fa' : '#9ca3af';
                const statusTxt = isCurr ? '현재 최상단' : '배치 ➔';
                return [
                    '<div onclick="window.applyCustomTopRootPartner(\'' + h.id + '\')" style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; background:' + bg + '; border:1px solid ' + border + '; border-radius:6px; cursor:pointer;">',
                    '<div style="display:flex; align-items:center; gap:8px;">',
                    '<strong style="color:#ffffff; font-size:12.5px;">' + h.name + '</strong>',
                    '<span style="color:#60a5fa; font-family:monospace; font-size:11.5px; font-weight:bold;">' + h.id + '</span>',
                    '<span style="background:#374151; color:#fbbf24; font-size:10.5px; font-weight:bold; padding:1px 6px; border-radius:4px;">' + h.rank + '</span>',
                    '<span style="color:#9ca3af; font-size:11px;">' + (h.memberType ? h.memberType : '') + '</span>',
                    '</div>',
                    '<span style="font-size:11px; font-weight:bold; color:' + statusColor + ';">' + statusTxt + '</span>',
                    '</div>'
                ].join('');
            }).join('')
            : '<div style="padding:12px; text-align:center; color:#6b7280; font-size:12px;">이전에 선택했던 카드 기록이 없습니다.</div>';

        overlay = document.createElement('div');
        overlay.id = 'bs-root-switch-modal-overlay';
        overlay.style.cssText = 'position:fixed !important; top:0 !important; left:0 !important; width:100vw !important; height:100dvh !important; background:rgba(0,0,0,0.65) !important; z-index:2147483645 !important; display:flex !important; align-items:center !important; justify-content:center !important; padding:12px !important; box-sizing:border-box !important;';

        overlay.innerHTML = [
            '<div onclick="event.stopPropagation()" style="width:min(440px, 94vw); background:#1f2937; border:1px solid #4b5563; border-radius:10px; padding:16px; color:#fff; box-shadow:0 20px 50px rgba(0,0,0,0.85); display:flex; flex-direction:column; gap:14px;">',
            '<div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #374151; padding-bottom:10px;">',
            '<strong style="font-size:14px; color:#60a5fa;">🔀 가상모드: 최상단 기준 카드(Root) 스위치</strong>',
            '<button type="button" onclick="document.getElementById(\'bs-root-switch-modal-overlay\').remove()" style="background:#374151; border:1px solid #4b5563; color:#e5e7eb; border-radius:4px; padding:3px 8px; font-size:11px; font-weight:bold; cursor:pointer;">닫기 ✕</button>',
            '</div>',
            '<div style="display:flex; gap:8px;">',
            '<button type="button" onclick="document.getElementById(\'bs-root-switch-modal-overlay\').remove(); window.toggleRootCardPickMode(true);" style="flex:1; padding:10px 12px; background:linear-gradient(135deg, #2563eb, #1d4ed8); border:1px solid #60a5fa; border-radius:6px; color:#fff; font-size:12.5px; font-weight:bold; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">',
            '<span>👆</span><span>계보도에서 카드 직접 클릭하여 선택</span>',
            '</button>',
            '<button type="button" onclick="window.applyCustomTopRootPartner(null, true)" title="전체 최상위 루트로 복귀" style="padding:10px 12px; background:#374151; border:1px solid #4b5563; border-radius:6px; color:#e5e7eb; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap;">전체 최상위로 복귀</button>',
            '</div>',
            '<div>',
            '<label style="display:block; font-size:11.5px; color:#9ca3af; margin-bottom:5px; font-weight:bold;">🔍 회원번호 또는 회원명으로 최상단 배치 (동명이인 자동 선택창 지원)</label>',
            '<div style="display:flex; gap:6px;">',
            '<input type="text" id="bs-root-switch-search-inp" placeholder="회원번호 또는 이름 입력" onkeydown="if(event.key===\'Enter\'){ window.searchAndSelectTopRootPartner(this.value); }" style="flex:1; background:#111827; border:1px solid #4b5563; color:#fff; border-radius:6px; padding:8px 10px; font-size:12.5px; outline:none;">',
            '<button type="button" onclick="window.searchAndSelectTopRootPartner(document.getElementById(\'bs-root-switch-search-inp\').value)" style="background:#10b981; border:1px solid #059669; color:#fff; border-radius:6px; padding:0 14px; font-size:12.5px; font-weight:bold; cursor:pointer;">최상단 배치</button>',
            '</div>',
            '</div>',
            '<div style="border-top:1px solid #374151; padding-top:10px;">',
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><span style="font-size:11.5px; color:#9ca3af; font-weight:bold;">🕘 이전에 선택했던 카드 (클릭 시 즉시 최상단 전환)</span></div>',
            '<div style="display:flex; flex-direction:column; gap:6px; max-height:210px; overflow-y:auto;">' + historyChipsHtml + '</div>',
            '</div>',
            '</div>'
        ].join('');

        overlay.addEventListener('click', function() { overlay.remove(); });
        document.body.appendChild(overlay);
    };
})();

// ============================================================================
// [22] 배지 달성률 '원형 - / + 버튼 UI' + 우측 세로 슬라이드 독 ('가상모드' & 'GitHub 업로드' 완벽 복원)
// ============================================================================
(function initCustomStepperAndVerticalSlideDockV22() {
    if (window._bsBadgeAndNavFinalV43_AllRestored) return;
    window._bsBadgeAndNavFinalV43_AllRestored = true;

    ['bsHeaderSlideZone', 'bsRightAutoSlideDock', 'bsBodyVerticalSlideDock'].forEach(function(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    });

    function ensureVerticalDockAndBadgeCSSV43() {
        let st = document.getElementById('bs-badge-final-v43-css');
        if (!st) {
            st = document.createElement('style');
            st.id = 'bs-badge-final-v43-css';
            document.head.appendChild(st);
        }
        st.textContent = [
            '.node-card, .node-card * { animation: none !important; transition: none !important; }',
            '.bs-card-top-badges span[data-v30-pct]::after { content: " " attr(data-v30-pct) "%" !important; font-weight: 800 !important; display: inline !important; }',
            '.bs-v30-hide { display: none !important; }',
            '.bs-pct-stepper-wrap { display: flex !important; align-items: center !important; justify-content: center !important; gap: 20px !important; width: 100% !important; padding: 8px 0 4px 0 !important; margin-top: 4px !important; user-select: none !important; }',
            '.bs-pct-stepper-btn { width: 34px !important; height: 34px !important; min-width: 34px !important; min-height: 34px !important; border-radius: 50% !important; background: #2b303c !important; border: 1px solid rgba(255, 255, 255, 0.06) !important; color: #e5e7eb !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; cursor: pointer !important; padding: 0 !important; }',
            '.bs-pct-stepper-btn:hover { background: #3b4252 !important; color: #ffffff !important; }',
            '.bs-pct-stepper-val { font-size: 14px !important; font-weight: 600 !important; color: #f3f4f6 !important; min-width: 44px !important; text-align: center !important; }',
            '#bsBodyVerticalSlideDock { position: fixed !important; top: 52% !important; right: 0 !important; transform: translate(calc(100% - 14px), -50%) !important; z-index: 999980 !important; display: flex !important; flex-direction: row !important; align-items: center !important; transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important; pointer-events: auto !important; }',
            '#bsBodyVerticalSlideDock:hover, #bsBodyVerticalSlideDock.bs-vdock-open { transform: translate(0, -50%) !important; }',
            '#bsBodyVerticalSlideHandle { width: 14px !important; height: 64px !important; background: linear-gradient(180deg, #1e293b, #0f172a) !important; border: 1px solid rgba(96, 165, 250, 0.5) !important; border-right: none !important; border-radius: 7px 0 0 7px !important; display: flex !important; align-items: center !important; justify-content: center !important; color: #60a5fa !important; font-size: 9px !important; font-weight: 900 !important; cursor: pointer !important; box-shadow: -2px 2px 8px rgba(0, 0, 0, 0.5) !important; user-select: none !important; }',
            '#bsBodyVerticalSlideTray { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 6px !important; padding: 10px 8px !important; background: rgba(17, 24, 39, 0.96) !important; backdrop-filter: blur(10px) !important; border: 1px solid rgba(75, 85, 99, 0.75) !important; border-right: none !important; border-radius: 10px 0 0 10px !important; box-shadow: -6px 4px 20px rgba(0, 0, 0, 0.7) !important; }',
            '.bs-vdock-icon-btn { display: inline-flex !important; align-items: center !important; justify-content: center !important; width: 34px !important; height: 34px !important; min-width: 34px !important; min-height: 34px !important; border-radius: 8px !important; border: 1px solid transparent !important; background: rgba(31, 41, 55, 0.55) !important; color: #d1d5db !important; cursor: pointer !important; padding: 0 !important; margin: 0 !important; box-sizing: border-box !important; transition: all 0.15s ease !important; }',
            '.bs-vdock-icon-btn:hover { background: rgba(55, 65, 81, 0.9) !important; color: #ffffff !important; transform: scale(1.05) !important; }',
            '.bs-vdock-icon-btn.bs-nav-active { background: rgba(37, 99, 235, 0.28) !important; border-color: rgba(96, 165, 250, 0.65) !important; color: #60a5fa !important; box-shadow: 0 0 10px rgba(37, 99, 235, 0.45) !important; }',
            '.bs-vdock-divider { width: 22px !important; height: 1px !important; background: rgba(75, 85, 99, 0.65) !important; margin: 2px 0 !important; }'
        ].join('\n');
    }

    function normalizeToStep10(val) {
        let num = parseInt(val, 10);
        if (isNaN(num) || num < 10) return 80;
        if (num > 100) return 100;
        return Math.max(10, Math.min(100, Math.round(num / 10) * 10));
    }

    function setupBadgeThresholdInputStep10() {
        const inputs = document.querySelectorAll('input[type="number"]');
        inputs.forEach(function(inp) {
            const rowTxt = (inp.closest('div') ? inp.closest('div').innerText : '') || '';
            if (rowTxt.includes('배지') || (inp.id || '').toLowerCase().includes('badge')) {
                let validVal = normalizeToStep10(localStorage.getItem('bs_badge_threshold_pct') ? localStorage.getItem('bs_badge_threshold_pct') : '80');
                inp.value = String(validVal);

                let rowContainer = inp.closest('#bs-badge-threshold-row') ? inp.closest('#bs-badge-threshold-row') : inp.closest('div');
                if (rowContainer) {
                    inp.style.setProperty('display', 'none', 'important');
                    rowContainer.style.setProperty('display', 'flex', 'important');
                    rowContainer.style.setProperty('flex-direction', 'column', 'important');
                    rowContainer.style.setProperty('align-items', 'stretch', 'important');

                    let stepper = rowContainer.querySelector('.bs-pct-stepper-wrap');
                    if (!stepper) {
                        stepper = document.createElement('div');
                        stepper.className = 'bs-pct-stepper-wrap';
                        stepper.innerHTML = [
                            '<button type="button" class="bs-pct-stepper-btn bs-step-minus" title="10% 감소"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg></button>',
                            '<span class="bs-pct-stepper-val">' + validVal + '%</span>',
                            '<button type="button" class="bs-pct-stepper-btn bs-step-plus" title="10% 증가"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg></button>'
                        ].join('');
                        const valDisplay = stepper.querySelector('.bs-pct-stepper-val');
                        const updatePct = function(delta) {
                            const cur = normalizeToStep10(localStorage.getItem('bs_badge_threshold_pct') ? localStorage.getItem('bs_badge_threshold_pct') : '80');
                            const next = Math.max(10, Math.min(100, cur + delta));
                            inp.value = String(next);
                            valDisplay.textContent = next + '%';
                            localStorage.setItem('bs_badge_threshold_pct', String(next));
                            if (typeof window.renderTreeCardStatusBadges === 'function') window.renderTreeCardStatusBadges();
                        };
                        stepper.querySelector('.bs-step-minus').onclick = function(e) { e.stopPropagation(); updatePct(-10); };
                        stepper.querySelector('.bs-step-plus').onclick = function(e) { e.stopPropagation(); updatePct(10); };
                        rowContainer.appendChild(stepper);
                    }
                }
            }
        });
    }

    window.updateVirtualModeBtnState = function() {
        const rootSwitchBtn = document.getElementById('bsVDockRootSwitchBtn');
        if (!rootSwitchBtn) return;
        const hasCustomRoot = Boolean(window.customTopRootId ? true : localStorage.getItem('bs_saved_custom_root_id'));
        const isActive = Boolean(window.isRootCardPickMode ? true : hasCustomRoot);
        rootSwitchBtn.classList.toggle('bs-nav-active', isActive);
    };

    function updateAllVerticalDockIconsActiveState() {
        const salesBtn = document.getElementById('bsVDockSalesWidgetBtn');
        if (salesBtn) {
            const salesW = document.getElementById('salesWidget');
            const isOpen = salesW && !salesW.classList.contains('closed') && window.getComputedStyle(salesW).display !== 'none';
            salesBtn.classList.toggle('bs-nav-active', Boolean(isOpen));
        }
        const perfBtn = document.getElementById('bsVDockPerfWidgetBtn');
        if (perfBtn) {
            const perfW = document.getElementById('perfWidget');
            const isOpen = perfW && !perfW.classList.contains('closed') && perfW.getAttribute('data-minimized') !== 'true';
            perfBtn.classList.toggle('bs-nav-active', Boolean(isOpen));
        }
        const navBtn = document.getElementById('bsVDockBizNavBtn');
        if (navBtn) {
            const popupOpen = Boolean(window.bizNavPopupWindow && !window.bizNavPopupWindow.closed);
            navBtn.classList.toggle('bs-nav-active', popupOpen);
        }
        const periodBtn = document.getElementById('bsVDockPeriodSearchBtn');
        if (periodBtn) {
            const popupOpen = Boolean(window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed);
            periodBtn.classList.toggle('bs-nav-active', popupOpen);
        }
        const treeModeBtn = document.getElementById('bsVDockTreeModeBtn');
        if (treeModeBtn) {
            treeModeBtn.classList.toggle('bs-nav-active', window.treeMode === 'recommender');
            treeModeBtn.title = (window.treeMode === 'recommender') ? '현재: 추천계보도 (클릭 시 후원계보도로 전환)' : '현재: 후원계보도 (클릭 시 추천계보도로 전환)';
        }
        window.updateVirtualModeBtnState();
    }

    window.triggerOneClickGitPush = async function(btnEl) {
        const now = new Date();
        const defaultMemo = now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0') + '_' +
            String(now.getHours()).padStart(2, '0') +
            String(now.getMinutes()).padStart(2, '0');

        const memo = window.prompt('GitHub에 업로드할 작업 메모를 입력하세요:', defaultMemo);
        if (memo === null) return;

        const origHtml = btnEl ? btnEl.innerHTML : '';
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.innerHTML = '<span style="font-size:10px; color:#60a5fa; font-weight:800;">UP</span>';
        }

        try {
            const baseUrl = (window.API_BASE ? window.API_BASE : 'http://127.0.0.1:3005').replace(/\/api\/?$/, '');
            const response = await window.fetch(baseUrl + '/api/git-push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: memo.trim() ? memo.trim() : defaultMemo })
            });
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error(result.message ? result.message : '업로드 실패');
            }
            window.alert('✅ [GitHub 원클릭 업로드 완료]\n\n' + result.message);
        } catch (err) {
            window.alert('❌ [GitHub 업로드 오류]\n' + err.message + '\n\n* 백엔드(server.js)가 실행 중인지 확인해 주세요.');
        } finally {
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.innerHTML = origHtml;
            }
        }
    };

    function makeVDockBtn(id, title, svgHtml, onClickFn) {
        let btn = document.getElementById(id);
        if (!btn) {
            btn = document.createElement('button');
            btn.id = id;
            btn.type = 'button';
            btn.className = 'bs-vdock-icon-btn';
            btn.title = title;
            btn.innerHTML = svgHtml;
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                onClickFn(e, btn);
                setTimeout(updateAllVerticalDockIconsActiveState, 80);
            });
        }
        return btn;
    }

    function buildAndSyncBodyVerticalSlideDock() {
        ensureVerticalDockAndBadgeCSSV43();
        setupBadgeThresholdInputStep10();

        let dock = document.getElementById('bsBodyVerticalSlideDock');
        let tray = document.getElementById('bsBodyVerticalSlideTray');

        if (!dock) {
            dock = document.createElement('div');
            dock.id = 'bsBodyVerticalSlideDock';

            const handle = document.createElement('div');
            handle.id = 'bsBodyVerticalSlideHandle';
            handle.title = '마우스를 올리면 도구 메뉴가 열립니다';
            handle.textContent = '❮';

            tray = document.createElement('div');
            tray.id = 'bsBodyVerticalSlideTray';

            const salesBtn = makeVDockBtn(
                'bsVDockSalesWidgetBtn',
                '매출/구독',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><line x1="10" y1="9" x2="8" y2="9"></line></svg>',
                function(e) {
                    if (typeof window.toggleSalesSidebar === 'function') window.toggleSalesSidebar(e);
                }
            );

            const perfBtn = makeVDockBtn(
                'bsVDockPerfWidgetBtn',
                '실적/수당',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line><line x1="2" y1="20" x2="22" y2="20"></line></svg>',
                function() {
                    if (typeof window.toggleFoldPerfWidget === 'function') window.toggleFoldPerfWidget();
                }
            );

            const navBtn = makeVDockBtn(
                'bsVDockBizNavBtn',
                '내비게이터',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>',
                function() {
                    if (typeof window.toggleBizNavigator === 'function') window.toggleBizNavigator();
                }
            );

            const periodBtn = makeVDockBtn(
                'bsVDockPeriodSearchBtn',
                '매출 기간 검색',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><circle cx="14.5" cy="15.5" r="2.5"></circle><line x1="16.5" y1="17.5" x2="18.5" y2="19.5"></line></svg>',
                function() {
                    if (typeof window.toggleSalesSearchPopup === 'function') window.toggleSalesSearchPopup();
                }
            );

            const treeModeBtn = makeVDockBtn(
                'bsVDockTreeModeBtn',
                '후원계보도 ↔ 추천계보도 전환',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><rect x="9" y="2" width="6" height="6" rx="1"></rect><rect x="2" y="16" width="6" height="6" rx="1"></rect><rect x="16" y="16" width="6" height="6" rx="1"></rect><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"></path><line x1="12" y1="12" x2="12" y2="8"></line></svg>',
                function() {
                    if (typeof window.toggleTreeMode === 'function') window.toggleTreeMode();
                }
            );

            // 🌟 복원 완료: 가상모드 (최상단 기준 카드 스위치 & 카드 직접 클릭 선택 모달 호출)
            const rootSwitchBtn = makeVDockBtn(
                'bsVDockRootSwitchBtn',
                '가상모드 (최상단 기준 카드 스위치)',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>',
                function(e) {
                    if (typeof window.openRootSwitchModal === 'function') {
                        window.openRootSwitchModal(e);
                    }
                }
            );

            const aiAdvisorBtn = makeVDockBtn(
                'bsVDockAiAdvisorBtn',
                'AI 어드바이저',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path><path d="M20 3v4"></path><path d="M22 5h-4"></path></svg>',
                function() {
                    if (typeof window.openAIAdvisorPopupWindow === 'function') window.openAIAdvisorPopupWindow();
                }
            );

            const githubPushBtn = makeVDockBtn(
                'bsVDockGitPushBtn',
                'GitHub 원클릭 업로드 (백엔드 + 프론트엔드 동시 저장)',
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path><path d="M12 12v9"></path><path d="m16 16-4-4-4 4"></path></svg>',
                function(e, btn) {
                    window.triggerOneClickGitPush(btn);
                }
            );

            tray.appendChild(salesBtn);
            tray.appendChild(perfBtn);
            tray.appendChild(navBtn);
            tray.appendChild(periodBtn);

            const divider = document.createElement('div');
            divider.className = 'bs-vdock-divider';
            tray.appendChild(divider);

            tray.appendChild(treeModeBtn);
            tray.appendChild(rootSwitchBtn);
            tray.appendChild(aiAdvisorBtn);
            tray.appendChild(githubPushBtn);

            dock.appendChild(handle);
            dock.appendChild(tray);
            document.body.appendChild(dock);

            let closeTimer = null;
            window.addEventListener('mousemove', function(ev) {
                const d = document.getElementById('bsBodyVerticalSlideDock');
                if (!d) return;
                const inBodyVerticalRange = ev.clientY >= 70 && ev.clientY <= (window.innerHeight - 50);
                const nearRightEdge = (window.innerWidth - ev.clientX) <= 22 && inBodyVerticalRange;
                const isHoveringDock = d.matches(':hover');

                if (nearRightEdge || isHoveringDock) {
                    clearTimeout(closeTimer);
                    d.classList.add('bs-vdock-open');
                    handle.textContent = '❯';
                } else if (d.classList.contains('bs-vdock-open')) {
                    clearTimeout(closeTimer);
                    closeTimer = setTimeout(function() {
                        if (!d.matches(':hover')) {
                            d.classList.remove('bs-vdock-open');
                            handle.textContent = '❮';
                        }
                    }, 200);
                }
            }, { passive: true });
        }

        ['toggleTreeBtn', 'bsRootSwitchBtn', 'customAiAdvisorBtn', 'oneClickGithubBtn'].forEach(function(oldId) {
            const oldEl = document.getElementById(oldId);
            if (oldEl && !oldEl.closest('#bsBodyVerticalSlideTray')) {
                oldEl.style.setProperty('display', 'none', 'important');
            }
        });

        updateAllVerticalDockIconsActiveState();
    }

    setInterval(buildAndSyncBodyVerticalSlideDock, 500);
    setTimeout(buildAndSyncBodyVerticalSlideDock, 100);
})();
// ============================================================================
// [23] 🌟 TiDB 품위유지 기준 CV 참조 + (소실적 CV + 본인 당기 CV) 달성률 통합 엔진
// ============================================================================
(function unifyDignityCalculationAndBadgeEngineV23() {
    if (window._bsUnifiedDignityEngineV23) return;
    window._bsUnifiedDignityEngineV23 = true;

    function normId(val) {
        if (!val) return '';
        const s = (typeof val === 'object') ? (val.id || val.member_id || val.memberId || '') : String(val);
        return String(s).trim().toLowerCase().replace(/^v[kj]-?/, '');
    }

    window.getDbRequiredMaintCV = function(rankName) {
        const rUpper = String(rankName || '').trim().toUpperCase();
        if (!rUpper || rUpper === 'GUEST' || rUpper === 'MEMBER' || rUpper === 'MANIA') return 0;
        if (window.dbRankMaintenancePolicies && window.dbRankMaintenancePolicies[rUpper] && window.dbRankMaintenancePolicies[rUpper].reqSmallCv > 0) {
            return Number(window.dbRankMaintenancePolicies[rUpper].reqSmallCv);
        }
        return 0;
    };

    window.computeUnifiedDignityMetrics = function(memberId) {
        const emptyRes = { currRank: 'GUEST', reqMaintCV: 0, selfTermCV: 0, minorSubTermCV: 0, totalRecognizedCV: 0, maintPct: 0, maintDiffCV: 0, isEligibleRank: false };
        if (!memberId || typeof window.findMemberNode !== 'function') return emptyRes;

        const mNode = window.findMemberNode(memberId);
        if (!mNode) return emptyRes;

        const currRank = String(mNode.rank || mNode.rank_name || 'GUEST').trim().toUpperCase();
        const reqMaintCV = Number(window.getDbRequiredMaintCV(currRank) || 0);
        const isEligibleRank = reqMaintCV > 0;

        if (!isEligibleRank) return { ...emptyRes, currRank };

        const allSales = window.allSalesData || window.integrated_sales_history || [];
        const cleanFn = typeof window.cleanDateStr === 'function' ? window.cleanDateStr : (s => String(s || '').trim().substring(0, 10));
        const mNorm = normId(memberId);
        const { setA, setB } = typeof window.getSublinePartnerSets === 'function' ? window.getSublinePartnerSets(mNode) : { setA: new Set(), setB: new Set() };

        let selfTermCV = 0, directTermA = 0, directTermB = 0;
        (allSales || []).forEach(s => {
            if (!s) return;
            const sNorm = normId(s.member_id || s.memberId || s.id);
            const cv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv ?? s.sales_cv ?? 0) : Number(s.cv ?? s.sales_cv ?? 0);
            if (cv <= 0) return;
            if (sNorm === mNorm) selfTermCV += cv;
            else if (setA.has(sNorm)) directTermA += cv;
            else if (setB.has(sNorm)) directTermB += cv;
        });

        const minorSubTermCV = Math.min(directTermA, directTermB);
        const totalRecognizedCV = minorSubTermCV + selfTermCV;
        const maintPct = reqMaintCV > 0 ? Math.min(100, Math.floor((totalRecognizedCV / reqMaintCV) * 100)) : 0;
        const maintDiffCV = Math.max(0, reqMaintCV - totalRecognizedCV);

        return { currRank, reqMaintCV, selfTermCV, minorSubTermCV, totalRecognizedCV, maintPct, maintDiffCV, isEligibleRank };
    };

    window.evaluateMemberCardBadgeStatus = function(memberId) {
        const res = { showPromoBadge: false, showMaintBadge: false, promoPct: 0, promoTargetRank: '', promoCurrPV: 0, promoReqPV: 0, maintPct: 0, maintCurrVal: 0, maintReqVal: 0, maintUnit: 'CV' };
        if (!memberId || typeof window.findMemberNode !== 'function') return res;

        let thresholdPct = parseInt(localStorage.getItem('bs_badge_threshold_pct') || '80', 10);
        if (isNaN(thresholdPct) || thresholdPct < 10) thresholdPct = 80;

        const mNode = window.findMemberNode(memberId);
        if (!mNode) return res;

        const { setA, setB } = typeof window.getSublinePartnerSets === 'function' ? window.getSublinePartnerSets(mNode) : { setA: new Set(), setB: new Set() };
        const allSales = window.allSalesData || window.integrated_sales_history || [];
        let aTotalPV = 0, bTotalPV = 0;

        (allSales || []).forEach(s => {
            if (!s) return;
            const sNorm = normId(s.member_id || s.memberId || s.id);
            const pv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv ?? s.sales_pv ?? 0) : Number(s.pv ?? s.sales_pv ?? 0);
            if (pv <= 0) return;
            if (setA.has(sNorm)) aTotalPV += pv;
            else if (setB.has(sNorm)) bTotalPV += pv;
        });

        const currRank = String(mNode.rank || mNode.rank_name || 'GUEST').toUpperCase();
        const currLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(currRank) : 0;
        const dbRanks = Array.isArray(window.dbRanksSorted) ? window.dbRanksSorted : [];
        const nextRank = dbRanks.find(r => Number(r.rank_level || 0) > currLevel && Number(r.minor_leg_pv || 0) > 0) || { rank_name: 'DIRECTOR', minor_leg_pv: 2100000 };
        const reqMinorPV = Number(nextRank.minor_leg_pv || 0);
        const minorPV = Math.min(aTotalPV, bTotalPV);

        if (reqMinorPV > 0) {
            res.promoPct = Math.floor((minorPV / reqMinorPV) * 100);
            res.promoTargetRank = nextRank.rank_name;
            res.promoCurrPV = minorPV;
            res.promoReqPV = reqMinorPV;
            res.showPromoBadge = (res.promoPct >= thresholdPct);
        }

        const dInfo = window.computeUnifiedDignityMetrics(memberId);
        if (dInfo.isEligibleRank) {
            res.maintPct = dInfo.maintPct;
            res.maintCurrVal = dInfo.totalRecognizedCV;
            res.maintReqVal = dInfo.reqMaintCV;
            res.showMaintBadge = (dInfo.maintPct >= thresholdPct);
        }
        return res;
    };
})();

// ============================================================================
// [24] 🚨 3005 포트 고정 + 안정적인 단일 로그인 오버레이 관리
// ============================================================================
(function masterPort3005AndStableLoginV24() {
    const TOKEN_KEY = 'BS_AUTH_TOKEN_V3';
    const host = window.location.hostname;
    const isLocal = (host === '127.0.0.1' || host === 'localhost' || host === '' || window.location.protocol === 'file:');
    window.API_BASE = isLocal ? 'http://127.0.0.1:3005' : window.location.origin;
    window.API_BASE_URL = window.API_BASE;

    window.showSecurityLoginOverlay = function() {
        if (document.getElementById('bs-auth-login-overlay')) return;

        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(TOKEN_KEY);

        const overlay = document.createElement('div');
        overlay.id = 'bs-auth-login-overlay';
        overlay.style.cssText = `
            position: fixed !important; top: 0 !important; left: 0 !important;
            width: 100vw !important; height: 100vh !important;
            background: #0b0f19 !important; z-index: 2147483647 !important;
            display: flex !important; align-items: center !important; justify-content: center !important;
            font-family: 'Pretendard', -apple-system, sans-serif !important;
        `;

        overlay.innerHTML = `
            <div style="background:#1f2937; border:1px solid #374151; border-radius:12px; width:360px; padding:30px 24px; box-shadow:0 25px 50px rgba(0,0,0,0.85); color:#fff; text-align:center;">
                <div style="width:52px; height:52px; margin:0 auto 14px; border-radius:12px; background:rgba(59,130,246,0.15); border:1px solid #3b82f6; display:flex; align-items:center; justify-content:center; font-size:24px;">🔒</div>
                <h2 style="margin:0 0 6px; font-size:18px; font-weight:800; color:#fff;">비지네스 시뮬레이터 V3.0</h2>
                <p style="margin:0 0 22px; font-size:12px; color:#9ca3af;">승인된 관리자 계정으로 로그인해 주세요.</p>
                <form id="bs-login-form" style="display:flex; flex-direction:column; gap:12px; text-align:left;">
                    <div>
                        <label style="display:block; font-size:11.5px; color:#d1d5db; margin-bottom:4px; font-weight:bold;">관리자 아이디 (ID)</label>
                        <input type="text" id="bs-login-id" placeholder="관리자 ID 입력" autocomplete="username" required
                               style="width:100%; box-sizing:border-box; padding:10px 12px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:13px; outline:none;">
                    </div>
                    <div>
                        <label style="display:block; font-size:11.5px; color:#d1d5db; margin-bottom:4px; font-weight:bold;">비밀번호 (Password)</label>
                        <input type="password" id="bs-login-pw" placeholder="비밀번호 입력" autocomplete="current-password" required
                               style="width:100%; box-sizing:border-box; padding:10px 12px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:13px; outline:none;">
                    </div>
                    <div id="bs-login-error" style="display:none; color:#ef4444; font-size:12px; font-weight:bold; text-align:center; padding:4px 0;"></div>
                    <button type="submit" id="bs-login-submit"
                            style="margin-top:6px; width:100%; padding:11px; background:#2563eb; border:1px solid #3b82f6; border-radius:6px; color:#fff; font-size:13.5px; font-weight:bold; cursor:pointer;">
                        로그인
                    </button>
                </form>
            </div>
        `;
        document.documentElement.appendChild(overlay);

        const form = document.getElementById('bs-login-form');
        const idInp = document.getElementById('bs-login-id');
        const pwInp = document.getElementById('bs-login-pw');
        const errEl = document.getElementById('bs-login-error');

        setTimeout(() => { if (idInp) idInp.focus(); }, 100);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errEl.style.display = 'none';
            const uid = idInp.value.trim();
            const upw = pwInp.value.trim();

            try {
                const res = await window.fetch(`${window.API_BASE}/api/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: uid, password: upw })
                });
                const data = await res.json();

                if (res.ok && data && data.success && data.token) {
                    sessionStorage.setItem(TOKEN_KEY, data.token);
                    localStorage.setItem(TOKEN_KEY, data.token);
                    overlay.remove();
                    if (typeof window.loadDbCompensationRates === 'function') await window.loadDbCompensationRates(true);
                    if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
                    return;
                }
            } catch (err) {
                errEl.innerText = '서버와 통신할 수 없습니다. 백엔드(3005번 포트) 실행 상태를 확인해 주세요.';
                errEl.style.display = 'block';
                return;
            }

            errEl.innerText = '아이디 또는 비밀번호가 일치하지 않습니다.';
            errEl.style.display = 'block';
            pwInp.value = '';
            pwInp.focus();
        });
    };
})();

// ============================================================================
// [25] 하위 파트너 신규 생성 시 기본 직급 'GUEST' 자동 고정 패치
// ============================================================================
(function enforceDefaultGuestRankOnNewPartnerV25() {
    function lockRankToGuest(container) {
        if (!container) return;
        const rankSelects = container.querySelectorAll('select#m-rank, select#member-rank, select#add-rank, select[name="rank"]');
        rankSelects.forEach(sel => {
            let guestOpt = Array.from(sel.options).find(o => String(o.value).toUpperCase() === 'GUEST');
            if (!guestOpt) {
                guestOpt = document.createElement('option');
                guestOpt.value = 'GUEST';
                guestOpt.textContent = 'GUEST';
                sel.insertBefore(guestOpt, sel.firstChild);
            }
            const modalEl = sel.closest('.modal, .popup, #addPartnerModal') || document.body;
            const titleText = (modalEl.querySelector('h2, h3, h4')?.innerText || '').trim();
            const isEditMode = titleText.includes('수정') || titleText.includes('편집');
            if (!isEditMode) {
                sel.value = 'GUEST';
                sel.style.pointerEvents = 'none';
                sel.style.opacity = '0.75';
            }
        });
    }
    document.addEventListener('click', () => setTimeout(() => lockRankToGuest(document.body), 50), true);
})();

// ============================================================================
// [26] 🔒 회원정보 수정 시 회원번호 더블클릭 ➔ 비밀번호 인증 후 편집 잠금 해제
// ============================================================================
(function enableMemberIdEditOnDblClickV26() {
    function isMemberIdInput(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        if (el.closest('#bs-auth-login-overlay') || el.type === 'password') return false;
        return el.id === 'edit-m-id';
    }

    function openPasswordVerifyModal(onSuccess) {
        const exist = document.getElementById('bs-id-unlock-pw-modal');
        if (exist) exist.remove();

        const modal = document.createElement('div');
        modal.id = 'bs-id-unlock-pw-modal';
        modal.style.cssText = 'position:fixed !important; top:0 !important; left:0 !important; width:100vw !important; height:100vh !important; background:rgba(0,0,0,0.75) !important; z-index:2147483647 !important; display:flex !important; align-items:center !important; justify-content:center !important;';
        modal.innerHTML = `
            <div style="background:#1f2937; border:1px solid #3b82f6; border-radius:10px; width:320px; padding:22px 20px; color:#fff; text-align:center;">
                <h3 style="margin:0 0 8px; font-size:15px;">🔓 회원번호 변경 잠금 해제</h3>
                <p style="margin:0 0 14px; font-size:11.5px; color:#9ca3af;">관리자 로그인 비밀번호를 입력해 주세요.</p>
                <form id="bs-id-unlock-form" style="display:flex; flex-direction:column; gap:10px;">
                    <input type="password" id="bs-id-unlock-pw-input" placeholder="관리자 비밀번호" required style="width:100%; box-sizing:border-box; padding:9px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; text-align:center;">
                    <div id="bs-id-unlock-err" style="display:none; color:#ef4444; font-size:11.5px; font-weight:bold;"></div>
                    <div style="display:flex; gap:8px;">
                        <button type="button" id="bs-id-unlock-cancel" style="flex:1; padding:8px; background:#374151; border:none; border-radius:6px; color:#fff; cursor:pointer;">취소</button>
                        <button type="submit" style="flex:1; padding:8px; background:#2563eb; border:none; border-radius:6px; color:#fff; font-weight:bold; cursor:pointer;">해제</button>
                    </div>
                </form>
            </div>
        `;
        document.documentElement.appendChild(modal);

        const pwInput = document.getElementById('bs-id-unlock-pw-input');
        const errBox = document.getElementById('bs-id-unlock-err');
        document.getElementById('bs-id-unlock-cancel').onclick = () => modal.remove();
        setTimeout(() => pwInput && pwInput.focus(), 50);

        document.getElementById('bs-id-unlock-form').onsubmit = async (e) => {
            e.preventDefault();
            const pw = pwInput.value.trim();
            if (!pw) return;
            try {
                const res = await window.fetch(`${window.API_BASE}/api/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: 'admin', password: pw })
                });
                const data = await res.json();
                if (res.ok && data && data.success) {
                    modal.remove();
                    onSuccess();
                    return;
                }
            } catch (err) {}
            errBox.innerText = '비밀번호가 일치하지 않습니다.';
            errBox.style.display = 'block';
        };
    }

    document.addEventListener('dblclick', (e) => {
        const targetInput = isMemberIdInput(e.target) ? e.target : null;
        if (!targetInput) return;
        e.preventDefault(); e.stopPropagation();

        openPasswordVerifyModal(() => {
            targetInput.disabled = false;
            targetInput.readOnly = false;
            targetInput.removeAttribute('readonly');
            targetInput.style.backgroundColor = '#1e293b';
            targetInput.style.border = '1.5px solid #3b82f6';
            targetInput.style.color = '#60a5fa';
            targetInput.dataset.unlockedByAuth = 'true';
            targetInput.focus();
            targetInput.select();
        });
    }, true);
})();

// ============================================================================
// [27] 🌟 VJ 멀티 캔버스 & 3005 포트 강제 라우팅 & VJ-002 자동채번 (클린 통합본)
// ============================================================================
(function initVjCanvasCompleteSolutionV27() {
    const MODE_KEY = 'BS_CANVAS_MODE_V1';
    const TOKEN_KEY = 'BS_AUTH_TOKEN_V3';

    const host = window.location.hostname;
    const isLocal = (host === '127.0.0.1' || host === 'localhost' || host === '' || window.location.protocol === 'file:');
    window.API_BASE = isLocal ? 'http://127.0.0.1:3005' : window.location.origin;
    window.API_BASE_URL = window.API_BASE;

    if (!window._vjModeBootInitializedV27) {
        window._vjModeBootInitializedV27 = true;
        localStorage.setItem(MODE_KEY, 'main');
        sessionStorage.setItem(MODE_KEY, 'main');
        window.currentCanvasMode = 'main';
    }
    window._vjCachedMembersMap = window._vjCachedMembersMap || {};

    function setCanvasMode(mode) {
        const cleanMode = (mode === 'vj') ? 'vj' : 'main';
        window.currentCanvasMode = cleanMode;
        localStorage.setItem(MODE_KEY, cleanMode);
        sessionStorage.setItem(MODE_KEY, cleanMode);
    }

    window.getNextVjAutoId = function() {
        let maxNum = 1;
        const sources = [window._vjCachedMembersMap || {}, window.flatMembersData || {}, window.memberMap || {}];
        sources.forEach(mapObj => {
            if (!mapObj || typeof mapObj !== 'object') return;
            Object.keys(mapObj).forEach(k => {
                const m = String(k).match(/^VJ-0*(\d+)$/i);
                if (m) {
                    const n = parseInt(m[1], 10);
                    if (!isNaN(n) && n < 100000 && n > maxNum) maxNum = n;
                }
            });
        });

        document.querySelectorAll('.node-card, [data-member-id]').forEach(el => {
            const txt = (el.getAttribute('data-member-id') || el.innerText || '');
            const matches = txt.match(/VJ-0*(\d+)/gi) || [];
            matches.forEach(token => {
                const n = parseInt(token.replace(/[^0-9]/g, ''), 10);
                if (!isNaN(n) && n < 100000 && n > maxNum) maxNum = n;
            });
        });

        return 'VJ-' + String(maxNum + 1).padStart(3, '0');
    };

    window.findMemberNameById = function(rawId) {
        if (!rawId) return '';
        const node = typeof window.findMemberNode === 'function' ? window.findMemberNode(rawId) : null;
        return node && node.name ? node.name : '';
    };

    window.fetch = function(input, init) {
        init = init || {};
        let urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        urlStr = urlStr.replace('127.0.0.1:3001', '127.0.0.1:3005').replace('localhost:3001', '127.0.0.1:3005');

        const isApiCall = urlStr.includes('/api/') || urlStr.includes(':3005');
        const isLoginCall = urlStr.includes('/api/login');
        const isAuthCheck = urlStr.includes('/api/auth-check');
        const method = (init && init.method) ? String(init.method).toUpperCase() : 'GET';
        const token = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
        const mode = (window.currentCanvasMode === 'vj') ? 'vj' : 'main';

        if (isApiCall && !isLoginCall && !isAuthCheck && (!token || document.getElementById('bs-auth-login-overlay'))) {
            if (typeof window.showSecurityLoginOverlay === 'function') window.showSecurityLoginOverlay();
            return Promise.resolve({
                ok: false,
                status: 401,
                clone: function() { return this; },
                json: function() { return Promise.resolve({ success: false, data: [], compRules: {} }); },
                text: function() { return Promise.resolve('{}'); }
            });
        }

        if (isApiCall) {
            if (token && !urlStr.includes('token=')) {
                urlStr += (urlStr.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token);
            }
            if (urlStr.includes('canvasMode=')) {
                urlStr = urlStr.replace(/canvasMode=[^&]+/, 'canvasMode=' + mode);
            } else {
                urlStr += (urlStr.includes('?') ? '&' : '?') + 'canvasMode=' + mode;
            }
            if (typeof window.getHeaderPeriodRange === 'function' && (urlStr.includes('/api/tree') || urlStr.includes('/api/sales'))) {
                const range = window.getHeaderPeriodRange();
                if (range.end && !urlStr.includes('endDate=') && !urlStr.includes('end=')) {
                    urlStr += '&startDate=' + encodeURIComponent(range.start) + '&endDate=' + encodeURIComponent(range.end);
                }
            }
            if (method === 'GET' && !urlStr.includes('_t=')) {
                urlStr += '&_t=' + Date.now();
            }
        }

        let requestBody = init && init.body ? init.body : null;
        if (isApiCall && (method === 'POST' || method === 'PUT') && requestBody) {
            try {
                const bodyObj = typeof requestBody === 'string' ? JSON.parse(requestBody) : Object.assign({}, requestBody);
                bodyObj._canvasMode = mode;

                if (urlStr.includes('/api/member') && method === 'POST' && mode === 'vj') {
                    let inputIdVal = String(bodyObj.id || bodyObj.member_id || '').trim().toUpperCase();
                    if (!inputIdVal || /^VK-/i.test(inputIdVal) || /^VJ-\d{5,}$/i.test(inputIdVal) || inputIdVal === 'VJ-001') {
                        inputIdVal = window.getNextVjAutoId();
                    }
                    bodyObj.id = inputIdVal;
                    bodyObj.member_id = inputIdVal;
                }
                requestBody = JSON.stringify(bodyObj);
            } catch (e) {}
        }

        return new Promise(function(resolve, reject) {
            const xhr = new XMLHttpRequest();
            xhr.open(method, urlStr, true);

            if (isApiCall) xhr.setRequestHeader('x-canvas-mode', mode);
            if (method !== 'GET') {
                xhr.setRequestHeader('Content-Type', 'application/json');
                if (token) xhr.setRequestHeader('x-auth-token', token);
            }

            xhr.onload = function() {
                if (xhr.status === 401 && !isLoginCall && typeof window.showSecurityLoginOverlay === 'function') {
                    window.showSecurityLoginOverlay();
                }
                const bodyText = xhr.responseText;
                let parsedJson = {};
                try { parsedJson = bodyText ? JSON.parse(bodyText) : {}; } catch (e) {}

                if (urlStr.includes('/api/tree') && parsedJson && parsedJson.flatMembers) {
                    window._vjCachedMembersMap = parsedJson.flatMembers;
                }

                const resObj = {
                    ok: xhr.status >= 200 && xhr.status < 300,
                    status: xhr.status,
                    clone: function() { return resObj; },
                    json: function() { return Promise.resolve(parsedJson); },
                    text: function() { return Promise.resolve(bodyText); }
                };
                resolve(resObj);
            };
            xhr.onerror = function() {
                reject(new TypeError('Failed to fetch'));
            };
            xhr.send(requestBody);
        });
    };

    window.toggleVjCanvasMode = async function(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const nextMode = (window.currentCanvasMode === 'vj') ? 'main' : 'vj';
        setCanvasMode(nextMode);
        if (typeof window.updateVjSwitchUI === 'function') window.updateVjSwitchUI();

        window.customTopRootId = null;
        window.currentSelectedId = null;
        window.perfData = [];
        const tbody = document.getElementById('perf-table-tbody');
        if (tbody) tbody.innerHTML = '';

        if (typeof window.fetchTreeData === 'function') {
            await window.fetchTreeData(true);
        } else {
            window.location.reload();
        }
    };

    window.updateVjSwitchUI = function() {
        const btn = document.getElementById('bsVjCanvasToggleBtn');
        if (!btn) return;
        const isVj = (window.currentCanvasMode === 'vj');
        const nextState = isVj ? 'vj' : 'main';
        if (btn.dataset.renderedState === nextState) return;
        btn.dataset.renderedState = nextState;

        btn.innerText = 'VJ';
        btn.title = isVj ? '현재: VJ 모드 활성 중 (클릭 시 기본 VK 계보도로 전환)' : '클릭하여 VJ 모드로 전환';

        const baseStyle = 'position:static !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; width:38px !important; min-width:38px !important; max-width:38px !important; height:28px !important; padding:0 !important; margin:0 !important; border-radius:6px !important; font-size:12px !important; font-weight:800 !important; cursor:pointer !important; box-sizing:border-box !important; flex-shrink:0 !important;';
        const colorStyle = isVj
            ? 'background:#172554 !important; color:#60a5fa !important; border:1.5px solid #60a5fa !important;'
            : 'background:#1e293b !important; color:#cbd5e1 !important; border:1px solid #475569 !important;';

        btn.style.cssText = baseStyle + colorStyle;
    };

    function syncAddPartnerModalVjId() {
        if (window.currentCanvasMode !== 'vj') return;
        const addModal = document.getElementById('addPartnerModal');
        if (!addModal || window.getComputedStyle(addModal).display === 'none') return;

        const idInp = document.getElementById('m-member-id');
        if (idInp && document.activeElement !== idInp) {
            const cur = String(idInp.value || '').trim();
            if (!cur || /^VK-/i.test(cur) || cur.toUpperCase() === 'VJ-001') {
                idInp.value = window.getNextVjAutoId();
            }
        }
    }

    setTimeout(async function() {
        const hasToken = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
        if (!hasToken) {
            if (typeof window.showSecurityLoginOverlay === 'function') window.showSecurityLoginOverlay();
            return;
        }
        try {
            const checkRes = await window.fetch(window.API_BASE + '/api/auth-check');
            if (!checkRes.ok) {
                if (typeof window.showSecurityLoginOverlay === 'function') window.showSecurityLoginOverlay();
                return;
            }
            if (typeof window.loadDbCompensationRates === 'function') await window.loadDbCompensationRates(true);
            if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
        } catch (e) {
            if (typeof window.showSecurityLoginOverlay === 'function') window.showSecurityLoginOverlay();
        }
    }, 150);

    setInterval(syncAddPartnerModalVjId, 300);
})();

// ============================================================================
// [28] 🖱️ 계보도 파트너 카드 마우스 드래그 앤 드롭으로 후원인 및 라인(A/B) 변경
// ============================================================================
(function initPartnerCardDragAndDropSponsorChangeV28() {
    let draggedMemberId = null;
    let draggedCardEl = null;

    function extractMemberIdFromCard(cardEl) {
        if (!cardEl) return null;
        const attrId = cardEl.getAttribute('data-member-id') || (cardEl.id ? cardEl.id.replace(/^card_/, '') : '');
        if (attrId && /^V[KJ]-/i.test(String(attrId).trim())) return String(attrId).trim().toUpperCase();
        const match = (cardEl.innerText || '').match(/\b(V[KJ]-[A-Z0-9]+)\b/i);
        return match ? match[1].toUpperCase() : null;
    }

    function bindDragEventsToCards() {
        document.querySelectorAll('.node-card').forEach(function(card) {
            if (card.dataset.dndBoundV28 === 'true') return;
            const mId = extractMemberIdFromCard(card);
            if (!mId) return;

            card.dataset.dndBoundV28 = 'true';
            card.setAttribute('draggable', 'true');

            card.addEventListener('mousedown', function(e) {
                if (e.target.tagName === 'BUTTON') return;
                e.stopPropagation();
            });
            card.addEventListener('dragstart', function(e) {
                draggedMemberId = extractMemberIdFromCard(card);
                draggedCardEl = card;
                if (e.dataTransfer) e.dataTransfer.setData('text/plain', draggedMemberId);
            });
            card.addEventListener('dragover', function(e) {
                if (!draggedMemberId) return;
                e.preventDefault();
            });
            card.addEventListener('drop', async function(e) {
                e.preventDefault();
                e.stopPropagation();
                const targetId = extractMemberIdFromCard(card);
                if (!draggedMemberId || !targetId || draggedMemberId === targetId) return;
                const posInput = window.prompt(draggedMemberId + ' 파트너를 ' + targetId + ' 산하 어느 라인으로 이동하시겠습니까? (A 또는 B 입력)', 'A');
                if (!posInput) return;
                const newPos = posInput.trim().toUpperCase() === 'B' ? 'B' : 'A';
                const sourceMember = window.findMemberNode(draggedMemberId) || { id: draggedMemberId, name: draggedMemberId };
                await window.fetch(window.API_BASE + '/api/member/' + encodeURIComponent(draggedMemberId), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        originalId: draggedMemberId, id: draggedMemberId, member_id: draggedMemberId,
                        name: sourceMember.name || draggedMemberId, rank: sourceMember.rank || 'GUEST',
                        type: sourceMember.type || '사업자', parentId: targetId, parent_id: targetId, position: newPos
                    })
                });
                if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
            });
        });
    }

    setInterval(bindDragEventsToCards, 600);
})();

// ============================================================================
// [29] ⏳ 헤더 기간 설정 '타임머신' 연동 헬퍼
// ============================================================================
(function initHeaderPeriodTimeMachineV29() {
    window.getHeaderPeriodRange = function() {
        const headerScope = document.querySelector('header, .header, .top-bar') || document.body;
        const dateInputs = Array.from(headerScope.querySelectorAll('input[type="date"], input[type="text"]'))
            .filter(function(el) {
                if (el.closest('.modal, .popup')) return false;
                const val = String(el.value || '').trim().replace(/\//g, '-');
                return /^\d{4}-\d{2}-\d{2}$/.test(val);
            });

        if (dateInputs.length >= 2) {
            return {
                start: String(dateInputs[0].value).trim().replace(/\//g, '-'),
                end: String(dateInputs[1].value).trim().replace(/\//g, '-'),
                startInput: dateInputs[0],
                endInput: dateInputs[1]
            };
        }
        return { start: '', end: '', startInput: null, endInput: null };
    };

    document.addEventListener('change', function(e) {
        if (e.target && e.target.closest('header, .header, .top-bar') && e.target.type === 'date') {
            if (typeof window.fetchTreeData === 'function') window.fetchTreeData(true);
        }
    }, true);
})();

// ============================================================================
// [30] 🕒 GitHub 업로드 작업메모 기본값을 'YYYY-MM-DD_HHMM' (24시간제)으로 자동 세팅
// ============================================================================
(function initGitPushDefaultMemoFormatV30() {
    window.getGitDefaultMemoTimeStr = function() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const hh = String(now.getHours()).padStart(2, '0');
        const min = String(now.getMinutes()).padStart(2, '0');
        return yyyy + '-' + mm + '-' + dd + '_' + hh + min;
    };
})();

// ============================================================================
// [31] ❓ 상단 헤더 우측 [⚙️] ➔ [VJ] ➔ [?] 흔들림 제로(0%) 1줄 고정 & 보상플랜 요약표
// ============================================================================
(() => {
    'use strict';

    const GROUP_ID = 'bs-header-inline-btn-group';
    const VJ_BTN_ID = 'bsVjCanvasToggleBtn';
    const HELP_BTN_ID = 'bs-comp-plan-help-btn-v32';

    function findGearButton() {
        return (
            document.querySelector('[data-bs-gear-btn="true"]') ||
            document.querySelector('button[aria-label*="설정"], button[title*="설정"]') ||
            Array.from(document.querySelectorAll('header button, nav button, .header button, .top-bar button')).find((btn) => {
                if (btn.id === VJ_BTN_ID || btn.id === HELP_BTN_ID) return false;
                const txt = (btn.textContent || '').trim();
                return txt.includes('⚙') || txt.includes('설정');
            }) ||
            null
        );
    }

    function createVjButton() {
        const btn = document.createElement('button');
        btn.id = VJ_BTN_ID;
        btn.type = 'button';
        btn.textContent = 'VJ';
        btn.title = 'VJ 캔버스 모드 전환';
        btn.style.cssText =
            'position:static !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; height:28px !important; padding:0 8px !important; border-radius:6px !important; border:1px solid #475569 !important; background:#1e293b !important; color:#e5e7eb !important; font-size:12px !important; font-weight:700 !important; cursor:pointer !important; flex-shrink:0 !important; white-space:nowrap !important;';

        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof window.toggleVjCanvasMode === 'function') {
                window.toggleVjCanvasMode(e);
            }
            if (typeof window.updateVjSwitchUI === 'function') {
                window.updateVjSwitchUI();
            }
        });

        return btn;
    }

    function createHelpButton() {
        const btn = document.createElement('button');
        btn.id = HELP_BTN_ID;
        btn.type = 'button';
        btn.textContent = '?';
        btn.title = '보상플랜 요약표 보기';
        btn.style.cssText =
            'position:static !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; width:28px !important; min-width:28px !important; height:28px !important; border-radius:6px !important; border:1px solid #475569 !important; background:#1e293b !important; color:#e5e7eb !important; font-size:13px !important; font-weight:800 !important; cursor:pointer !important; flex-shrink:0 !important; white-space:nowrap !important;';

        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof window.openCompensationPlanPopup === 'function') {
                window.openCompensationPlanPopup();
            }
        });

        return btn;
    }

    function mountStableSingleRowButtons() {
        const gearBtn = findGearButton();
        if (!gearBtn || !gearBtn.parentNode) return;

        let inlineGroup = document.getElementById(GROUP_ID);
        const vjBtnExist = document.getElementById(VJ_BTN_ID);
        const helpBtnExist = document.getElementById(HELP_BTN_ID);

        // 1) 이미 한 줄 그룹 안에 세 버튼이 모두 정상 배치되어 있으면 상태만 갱신하고 종료
        if (
            inlineGroup &&
            vjBtnExist &&
            helpBtnExist &&
            inlineGroup.contains(gearBtn) &&
            inlineGroup.contains(vjBtnExist) &&
            inlineGroup.contains(helpBtnExist)
        ) {
            if (typeof window.updateVjSwitchUI === 'function') {
                window.updateVjSwitchUI();
            }
            return;
        }

        // 2) 그룹 컨테이너가 없으면 톱니바퀴 버튼 위치 앞에 생성
        if (!inlineGroup) {
            inlineGroup = document.createElement('div');
            inlineGroup.id = GROUP_ID;
            inlineGroup.style.cssText =
                'display:inline-flex !important; align-items:center !important; gap:6px !important; flex-wrap:nowrap !important; white-space:nowrap !important; flex-shrink:0 !important; margin-left:6px !important; vertical-align:middle !important;';
            gearBtn.parentNode.insertBefore(inlineGroup, gearBtn);
        }

        // 3) [⚙️] -> [VJ] -> [?] 순서대로 그룹 안에 배치(중복 생성 없이 기존 요소 이동)
        if (!inlineGroup.contains(gearBtn)) {
            inlineGroup.appendChild(gearBtn);
        }

        const vjBtn = vjBtnExist || createVjButton();
        if (!inlineGroup.contains(vjBtn)) {
            inlineGroup.appendChild(vjBtn);
        }

        const helpBtn = helpBtnExist || createHelpButton();
        if (!inlineGroup.contains(helpBtn)) {
            inlineGroup.appendChild(helpBtn);
        }

        // 4) VJ 스위치 UI 상태 동기화
        if (typeof window.updateVjSwitchUI === 'function') {
            window.updateVjSwitchUI();
        }
    }

    window.mountStableSingleRowButtons = mountStableSingleRowButtons;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(mountStableSingleRowButtons, 150), { once: true });
    } else {
        setTimeout(mountStableSingleRowButtons, 150);
    }

    // 앞서 만든 오케스트레이터가 있으면 등록, 없으면 1회/지연 실행
    if (window.__BS_PATCH_ORCHESTRATOR__ && typeof window.__BS_PATCH_ORCHESTRATOR__.register === 'function') {
        window.__BS_PATCH_ORCHESTRATOR__.register({
            id: 'header-inline-buttons-v32',
            priority: 30,
            apply: mountStableSingleRowButtons
        });
    } else {
        setTimeout(mountStableSingleRowButtons, 600);
    }
})();

// ============================================================================
// [32] 🔄 우측 상단 컨트롤 바(- ⊙ ⤢ +) 내부에 VJ 초기화(🔄) 아이콘 장착
// ============================================================================
(function initVjResetIconInRightToolbarV32() {
    window.handleResetVjCanvas = async function() {
        const confirmed = window.confirm('현재 VJ 캔버스의 모든 파트너와 매출 내역을 삭제하고 최초 상태(VJ-001 박성혜 마스터 1명)로 초기화하시겠습니까?');
        if (!confirmed) return;

        try {
            const res = await window.fetch(window.API_BASE + '/api/vj/reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-canvas-mode': 'vj' },
                body: JSON.stringify({ _canvasMode: 'vj' })
            });
            const data = await res.json();
            if (res.ok && data && data.success) {
                window._vjCachedMembersMap = {};
                if (typeof window.fetchTreeData === 'function') await window.fetchTreeData(true);
                else window.location.reload();
            }
        } catch (err) {}
    };

    function mountResetIconIntoRightToolbar() {
        if (document.getElementById('bs-vj-floating-reset-btn-v33')) return;

        const rightToolbar = document.querySelector('.zoom-controls');
        if (!rightToolbar) return;

        const resetBtn = document.createElement('button');
        resetBtn.id = 'bs-vj-floating-reset-btn-v33';
        resetBtn.type = 'button';
        resetBtn.title = 'VJ 모드 초기화 (VJ-001 초기 상태로 리셋)';
        resetBtn.innerHTML = '↺';
        resetBtn.style.cssText = 'width:28px !important; height:28px !important; border-radius:6px !important; background:transparent !important; border:none !important; color:#cbd5e1 !important; font-size:15px !important; font-weight:bold !important; cursor:pointer !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; padding:0 !important; margin:0 2px !important;';
        resetBtn.onclick = function(e) {
            e.preventDefault();
            e.stopPropagation();
            window.handleResetVjCanvas();
        };

        rightToolbar.insertBefore(resetBtn, rightToolbar.firstChild);
        rightToolbar.style.setProperty('display', 'inline-flex', 'important');
        rightToolbar.style.setProperty('align-items', 'center', 'important');
        rightToolbar.style.setProperty('width', 'auto', 'important');
    }

    setInterval(mountResetIconIntoRightToolbar, 500);
})();
// ============================================================================
// [33] 🎢 계보도 캔버스 60fps 부드러운 마우스 휠(Smooth Wheel) 상하/좌우 스크롤 복원
//      - 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호를 완전히 제거한 안전 버전
// ============================================================================
(function initSmoothTreeCanvasWheelPanV33() {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let isAnimating = false;

    function getTreeWrapperEl() {
        return document.getElementById('tree-wrapper') ? document.getElementById('tree-wrapper') : document.querySelector('.tree-wrapper');
    }

    function parseCurrentTransform(el) {
        let x = typeof window.panX === 'number' ? window.panX : 0;
        let y = typeof window.panY === 'number' ? window.panY : 0;
        let scale = typeof window.scale === 'number' ? window.scale : 0.85;

        if (!el) return { x: x, y: y, scale: scale };

        const st = window.getComputedStyle(el);
        const tr = st.transform ? st.transform : (el.style.transform ? el.style.transform : '');

        if (tr && tr !== 'none') {
            const m2d = tr.match(/matrix\(([^)]+)\)/);
            if (m2d && m2d[1]) {
                const vals = m2d[1].split(',').map(function(v) { return parseFloat(v.trim()); });
                if (vals.length >= 6) {
                    if (!isNaN(vals[0]) && vals[0] > 0) scale = vals[0];
                    if (!isNaN(vals[4])) x = vals[4];
                    if (!isNaN(vals[5])) y = vals[5];
                }
            }
        }
        return { x: x, y: y, scale: scale };
    }

    function applyCanvasTransform(el, x, y, scale) {
        if (!el) return;
        window.panX = x;
        window.panY = y;
        window.scale = scale;

        const transformValue = 'translate(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px) scale(' + scale + ')';
        el.style.setProperty('transition', 'none', 'important');
        el.style.setProperty('transform-origin', '0 0', 'important');
        el.style.setProperty('transform', transformValue, 'important');
    }

    function smoothWheelStep() {
        if (!isAnimating) return;

        const wrapper = getTreeWrapperEl();
        if (!wrapper) {
            isAnimating = false;
            return;
        }

        const ease = 0.28;
        const dx = targetX - currentX;
        const dy = targetY - currentY;

        if (Math.abs(dx) < 0.4 && Math.abs(dy) < 0.4) {
            currentX = targetX;
            currentY = targetY;
            isAnimating = false;
        } else {
            currentX += dx * ease;
            currentY += dy * ease;
        }

if (typeof window.clampPanYToTopBoundary === 'function') {
            currentY = window.clampPanYToTopBoundary(currentY);
            targetY = window.clampPanYToTopBoundary(targetY);
        }
        const curScale = typeof window.scale === 'number' ? window.scale : 0.85;
        applyCanvasTransform(wrapper, currentX, currentY, curScale);

        if (isAnimating) {
            requestAnimationFrame(smoothWheelStep);
        }
    }

    // 마우스로 직접 캔버스를 잡고 드래그할 때는 휠 관성 애니메이션 즉시 정지
    window.addEventListener('pointerdown', function() {
        isAnimating = false;
    }, { capture: true });

    // 계보도 영역 마우스 휠 이벤트 가로채기 (상하/좌우 스크롤 작동)
    window.addEventListener('wheel', function(e) {
        const t = e.target;
        if (!t || typeof t.closest !== 'function') return;

        // 좌측 매출 패널, 하단 실적 집계 위젯, 상단 헤더, 모달창 내부에서는 자체 스크롤 유지
        const isInsideOtherPanel = Boolean(
            t.closest('#salesWidget') ? true :
            t.closest('#perfWidget') ? true :
            t.closest('#bonusDetailModal') ? true :
            t.closest('#memberEditModal') ? true :
            t.closest('#addPartnerModal') ? true :
            t.closest('#filterWidget') ? true :
            t.closest('.bs-inpage-modal-wrap-v29') ? true :
            t.closest('.settings-menu') ? true :
            t.closest('#settingsDropdown') ? true :
            t.closest('header') ? true :
            t.closest('aside') ? true : false
        );

        if (isInsideOtherPanel) return;

        const wrapper = getTreeWrapperEl();
        if (!wrapper) return;

        e.preventDefault();
        e.stopPropagation();

        // Ctrl 키(또는 Mac Cmd 키)를 누른 채 휠을 굴리면 확대/축소(Zoom)로 동작
        if (Boolean(e.ctrlKey) ? true : Boolean(e.metaKey)) {
            if (typeof window.changeZoom === 'function') {
                window.changeZoom(e.deltaY > 0 ? -0.06 : 0.06, e.clientX, e.clientY);
            }
            return;
        }

        const multiplier = (e.deltaMode === 1) ? 32 : (e.deltaMode === 2 ? 300 : 1);
        let deltaX = e.deltaX * multiplier;
        let deltaY = e.deltaY * multiplier;

        // Shift 키를 누르고 휠을 굴리면 좌우 스크롤로 전환
        if (e.shiftKey && Math.abs(deltaX) < Math.abs(deltaY)) {
            deltaX = deltaY;
            deltaY = 0;
        }

        if (!isAnimating) {
            const cur = parseCurrentTransform(wrapper);
            currentX = cur.x;
            currentY = cur.y;
            targetX = cur.x;
            targetY = cur.y;
        }

        const speed = 1.25;
        targetX -= deltaX * speed;
        targetY -= deltaY * speed;
        if (typeof window.clampPanYToTopBoundary === 'function') {
            targetY = window.clampPanYToTopBoundary(targetY);
        }
        
        if (!isAnimating) {
            isAnimating = true;
            requestAnimationFrame(smoothWheelStep);
        }
    }, { passive: false, capture: true });
})();
// ============================================================================
// [34] ⌨️ ESC 키 입력 시 시뮬레이터 전체 화면 및 상태 완벽 초기화
//      - 모든 모달/인페이지 팝업 닫기 + 좌측/하단 패널 접기 + 검색/선택/가상모드 해제 + 계보도 정중앙 정렬
// ============================================================================
(function initEscapeKeyFullPageResetV34() {
    window.resetSimulatorPageToInitialState = function() {
        // 1. 열려 있는 기본 모달창 모두 닫기
        const modalIds = [
            'addPartnerModal',
            'memberEditModal',
            'bonusDetailModal',
            'filterWidget',
            'bs-root-switch-modal-overlay',
            'bs-duplicate-partner-modal',
            'bs-dnd-line-modal-v28',
            'bs-id-unlock-pw-modal',
            'bs-mobile-drawer-overlay'
        ];
        modalIds.forEach(function(id) {
            const el = document.getElementById(id);
            if (!el) return;
            if (id.indexOf('bs-') === 0 && id !== 'bs-mobile-drawer-overlay') {
                el.remove();
            } else {
                el.style.setProperty('display', 'none', 'important');
            }
        });

        // 2. 맥북 스타일 인페이지 팝업 모달(내비게이터, 매출 기간 검색, 보상플랜 요약표 등) 모두 닫기
        document.querySelectorAll('.bs-inpage-modal-wrap-v29').forEach(function(wrap) {
            wrap.remove();
        });
        if (window.bizNavPopupWindow && !window.bizNavPopupWindow.closed) {
            try { window.bizNavPopupWindow.close(); } catch (e) {}
        }
        if (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed) {
            try { window.salesSearchPopupWindow.close(); } catch (e) {}
        }
        window.bizNavPopupWindow = null;
        window.salesSearchPopupWindow = null;

        // 3. 상단 톱니바퀴 표시 설정 드롭다운 메뉴 닫기
        const settingsMenu = document.getElementById('settingsDropdown') ? document.getElementById('settingsDropdown') : document.querySelector('.settings-menu');
        if (settingsMenu) {
            settingsMenu.style.setProperty('display', 'none', 'important');
        }

        // 4. 좌측 매출/구독 내역 패널 슬라이드 접기
        const salesW = document.getElementById('salesWidget');
        if (salesW) {
            salesW.classList.add('closed');
            salesW.style.setProperty('transform', 'translateX(-100%)', 'important');
        }

        // 5. 하단 실적/수당 시뮬레이터 위젯 슬라이드 접기
        if (typeof window.setPerfSidebarState === 'function') {
            window.setPerfSidebarState(true);
        }
        const perfW = document.getElementById('perfWidget');
        if (perfW) {
            perfW.style.setProperty('left', '0px', 'important');
        }

        // 6. 검색창 입력값 및 검색 하이라이트 초기화
        ['searchInput', 'salesSearchInput', 'bs-mobile-search-inp'].forEach(function(inpId) {
            const inp = document.getElementById(inpId);
            if (inp) {
                inp.value = '';
                inp.blur();
            }
        });
        if (window.searchedHighlightIds && typeof window.searchedHighlightIds.clear === 'function') {
            window.searchedHighlightIds.clear();
        }

        // 7. 가상모드(특정 파트너 최상단 고정 및 카드 픽커 모드) 해제 -> 전체 최상위 루트로 복귀
        if (typeof window.toggleRootCardPickMode === 'function') {
            window.toggleRootCardPickMode(false);
        }
        window.customTopRootId = null;
        localStorage.removeItem('bs_saved_custom_root_id');
        if (typeof window.isolateSubtreeInDOM === 'function') {
            window.isolateSubtreeInDOM(null);
        }

        // 8. 후원계보도 기본 모드로 복원 및 카드 선택 해제
        window.treeMode = 'sponsor';
        window.currentSelectedId = null;

        const salesName = document.getElementById('sales-target-name');
        if (salesName) salesName.innerText = '선택 안됨';
        const perfName = document.getElementById('perf-target-name');
        if (perfName) perfName.innerText = '(선택 안됨)';

        if (typeof window.loadMemberSales === 'function') {
            window.loadMemberSales(null);
        }
        if (typeof window.calculateLocalPerformance === 'function') {
            window.calculateLocalPerformance(null);
        }

        // 9. 계보도 재렌더링 및 루트 카드 화면 정중앙 정렬(초기 줌 배율 복원)
        if (typeof window.renderTree === 'function') {
            window.renderTree(true);
        }
        setTimeout(function() {
            if (typeof window.centerRootNode === 'function') {
                window.centerRootNode();
            }
            if (typeof window.applyCardHighlights === 'function') {
                window.applyCardHighlights();
            }
        }, 80);
    };

    // 캡처 단계에서 ESC 키를 감지하여 어떤 상태에서도 즉시 페이지 초기화 실행
    window.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' ? true : (e.keyCode === 27)) {
            // 로그인 화면이 떠 있을 때는 제외
            if (document.getElementById('bs-auth-login-overlay')) return;

            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') {
                e.stopImmediatePropagation();
            }

            window.resetSimulatorPageToInitialState();

            // 만약 아예 브라우저 새로고침(F5)과 동일한 완전 초기화를 원하실 경우 아래 주석을 해제하시면 됩니다:
            // window.location.reload();
        }
    }, true);
})();
// ============================================================================
// [35] 🎯 본인 매출(70만 PV -> MANIA / 7만 PV -> MEMBER) 자동 승급 + 4기수 이내(RECENT_4) 승급 판정 + 내비게이터 소실적 마킹 완성본
//      1) 초기 직급이 GUEST/MEMBER인 파트너(예: VJ-004 호소야)라도 본인 매출이 700,000 PV 이상이면 즉시 MANIA로 자동 승급!
//      2) 매니아 -> 디렉터(210만 PV), 디렉터 -> 에메랄드(1,400만 PV)는 반드시 '연속 4기수 합산 소실적 PV'로만 판정
//      3) VJ 모드와 VK 모드의 회원 ID 및 직급 캐시가 절대 섞이지 않도록 모드별 분리 적용
//      4) 복사 시 문법 에러를 유발하는 파이프(||) 및 백틱(`) 기호 완전 배제
// ============================================================================
(function restoreStrict4TermRankAndFullNavigatorV35() {
    const RANK_CACHE_KEY = 'BS_COMPUTED_RANK_CACHE_V35_MODE_SAFE';

    function normId(val) {
        if (!val) return '';
        let s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        return String(s).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function modeSafeCacheKey(val) {
        if (!val) return '';
        let s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        const raw = String(s).trim().toLowerCase();
        if (raw.indexOf('vj') === 0) return 'vj_' + raw.replace(/^vj-?0*/, '');
        if (raw.indexOf('vk') === 0) return 'vk_' + raw.replace(/^vk-?0*/, '');
        const prefix = (window.currentCanvasMode === 'vj') ? 'vj_' : 'vk_';
        return prefix + raw.replace(/^v[kj]-?0*/, '');
    }

    function loadComputedRankCache() {
        try {
            const raw = localStorage.getItem(RANK_CACHE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function saveComputedRankCache(cacheObj) {
        try {
            localStorage.setItem(RANK_CACHE_KEY, JSON.stringify(cacheObj ? cacheObj : {}));
        } catch (e) {}
    }

    window.applyCachedRanksToTreeMemory = function() {
        const cache = loadComputedRankCache();
        if (!cache) return;

        function walkNode(n) {
            if (!n) return;
            const k = modeSafeCacheKey(n.id ? n.id : n.member_id);
            if (k && cache[k]) {
                n.rank = cache[k];
                n.rank_name = cache[k];
            }
            if (n.left && typeof n.left === 'object') walkNode(n.left);
            if (n.right && typeof n.right === 'object') walkNode(n.right);
            if (Array.isArray(n.children)) {
                n.children.forEach(function(c) { walkNode(c); });
            }
        }

        if (window.treeData) walkNode(window.treeData);
        if (window.flatMembersData && typeof window.flatMembersData === 'object') {
            Object.keys(window.flatMembersData).forEach(function(key) {
                const m = window.flatMembersData[key];
                const k = modeSafeCacheKey(m && m.id ? m.id : key);
                if (m && k && cache[k]) {
                    m.rank = cache[k];
                    m.rank_name = cache[k];
                }
            });
        }
        if (window.memberMap instanceof Map) {
            window.memberMap.forEach(function(m, key) {
                const k = modeSafeCacheKey(m && m.id ? m.id : key);
                if (m && k && cache[k]) {
                    m.rank = cache[k];
                    m.rank_name = cache[k];
                }
            });
        }
    };

    function isSameYearMonthHalf(y1, m1, h1, y2, m2, h2) {
        return (y1 === y2 && m1 === m2 && h1 === h2);
    }

    function isAfterYearMonthHalf(y1, m1, h1, y2, m2, h2) {
        if (y1 > y2) return true;
        if (y1 === y2 && m1 > m2) return true;
        if (y1 === y2 && m1 === m2 && h1 > h2) return true;
        return false;
    }

    // 1. 두 기수 키 사이의 모든 연속 반월 기수 배열 생성
    window.buildContinuousPeriodKeys = function(minKey, maxKey) {
        if (!minKey) return [];
        if (!maxKey) return [minKey];
        const p1 = String(minKey).split('-');
        const p2 = String(maxKey).split('-');
        if (p1.length < 3) return [minKey];
        if (p2.length < 3) return [minKey];

        let y = parseInt(p1[0], 10);
        let m = parseInt(p1[1], 10);
        let h = parseInt(p1[2], 10);

        const endY = parseInt(p2[0], 10);
        const endM = parseInt(p2[1], 10);
        const endH = parseInt(p2[2], 10);

        const result = [];
        let safety = 0;
        while (safety++ < 240) {
            const key = y + '-' + String(m).padStart(2, '0') + '-' + (h === 1 ? '1' : '2');
            result.push(key);
            if (isSameYearMonthHalf(y, m, h, endY, endM, endH)) break;
            if (isAfterYearMonthHalf(y, m, h, endY, endM, endH)) break;

            if (h === 1) {
                h = 2;
            } else {
                h = 1;
                m += 1;
                if (m > 12) {
                    m = 1;
                    y += 1;
                }
            }
        }
        return result;
    };

    // 2. 특정 기준 기수(anchorKey)로부터 정확히 연속된 최근 N개 기수 키 반환
    window.getContinuousRecentNPeriodKeys = function(anchorKey, count) {
        const n = count ? count : 4;
        let parts = String(anchorKey ? anchorKey : '2026-11-2').split('-');
        if (parts.length < 3) parts = ['2026', '11', '2'];

        let y = parseInt(parts[0], 10);
        let m = parseInt(parts[1], 10);
        const rawHalf = String(parts[2]).trim();
        let h = (rawHalf === '1' ? true : (rawHalf === '전')) ? 1 : 2;

        const keys = [];
        for (let i = 0; i < n; i++) {
            const mmStr = String(m).padStart(2, '0');
            const sortKey = y + '-' + mmStr + '-' + (h === 1 ? '1' : '2');
            const label = m + '월 ' + (h === 1 ? '1기' : '2기') + '(' + mmStr + '-' + (h === 1 ? '전' : '후') + ')';
            keys.push({ sortKey: sortKey, label: label });

            if (h === 2) {
                h = 1;
            } else {
                h = 2;
                m -= 1;
                if (m < 1) {
                    m = 12;
                    y -= 1;
                }
            }
        }
        return keys;
    };

    // 3. 🌟 본인 누적 매출(70만 PV -> MANIA, 7만 PV -> MEMBER) + 4기수 이내(RECENT_4) 산하 실적 직급 판정 함수
    window.resolveHistoricalRank = function(memberObj, orderKey, rawSk, backendMembersMap, accAPV, accBPV, recent4APV, recent4BPV, legQualifyInfo, selfTotalPV) {
        if (!memberObj) return 'GUEST';
        const rawDbRank = String(memberObj.rank ? memberObj.rank : (memberObj.rank_name ? memberObj.rank_name : 'GUEST')).trim().toUpperCase();
        const myPV = typeof selfTotalPV === 'number' ? selfTotalPV : 0;

        // 3-1. 본인 매출(myPV) 기준 기본 직급(GUEST -> MEMBER -> MANIA) 결정
        let achievedRank = 'GUEST';
        if (myPV >= 700000) {
            achievedRank = 'MANIA';
        } else if (myPV >= 70000) {
            achievedRank = (rawDbRank === 'GUEST' ? 'MEMBER' : (rawDbRank === 'MEMBER' ? 'MEMBER' : 'MANIA'));
        } else {
            if (rawDbRank === 'GUEST' ? true : (rawDbRank === 'MEMBER')) {
                achievedRank = rawDbRank;
            } else {
                achievedRank = 'MANIA';
            }
        }

        if (achievedRank === 'GUEST' ? true : (achievedRank === 'MEMBER')) {
            return achievedRank;
        }

        // 3-2. MANIA 달성자에 대해 산하 소실적(DIRECTOR/EMERALD는 연속 4기수 합산, DIAMOND 이상은 전체 누적) 평가
        const totalMinorLegPV = Math.min(accAPV ? accAPV : 0, accBPV ? accBPV : 0);
        const r4A = (recent4APV !== undefined && recent4APV !== null) ? recent4APV : 0;
        const r4B = (recent4BPV !== undefined && recent4BPV !== null) ? recent4BPV : 0;
        const recent4MinorLegPV = Math.min(r4A, r4B);

        const rawDbRanks = (Array.isArray(window.dbRanksSorted) && window.dbRanksSorted.length > 0)
            ? window.dbRanksSorted
            : [
                { rank_id: 4, rank_level: 4, rank_name: 'DIRECTOR', period_type: 'RECENT_4', minor_leg_pv: 2100000, required_partner_rank_id: 3, is_direct_sponsor: 1 },
                { rank_id: 5, rank_level: 5, rank_name: 'EMERALD', period_type: 'RECENT_4', minor_leg_pv: 14000000, required_partner_rank_id: 3, is_direct_sponsor: 1 },
                { rank_id: 6, rank_level: 6, rank_name: 'DIAMOND', period_type: 'UNLIMITED', minor_leg_pv: 100000000, required_partner_rank_id: 4, is_direct_sponsor: 0 }
            ];

        const orderedDbRanks = rawDbRanks.slice().sort(function(a, b) {
            return Number(a.rank_level ? a.rank_level : 0) - Number(b.rank_level ? b.rank_level : 0);
        });

        for (let i = 0; i < orderedDbRanks.length; i++) {
            const rRow = orderedDbRanks[i];
            const rName = String(rRow.rank_name ? rRow.rank_name : '').trim().toUpperCase();
            const reqMinorPv = Number(rRow.minor_leg_pv ? rRow.minor_leg_pv : 0);
            if (reqMinorPv <= 0) continue;

            const periodType = String(rRow.period_type ? rRow.period_type : '').trim().toUpperCase();
            const isRecent4Restricted = Boolean(periodType === 'RECENT_4' ? true : (rName === 'DIRECTOR' ? true : (rName === 'EMERALD')));
            const compareMinorPV = isRecent4Restricted ? recent4MinorLegPV : totalMinorLegPV;

            if (compareMinorPV < reqMinorPv) continue;

            const reqPartnerRankId = rRow.required_partner_rank_id;
            const isDirectSponsor = Number(rRow.is_direct_sponsor ? rRow.is_direct_sponsor : 0) === 1;

            if (reqPartnerRankId !== null && reqPartnerRankId !== undefined && reqPartnerRankId > 0 && legQualifyInfo) {
                if (isDirectSponsor) {
                    if (legQualifyInfo.maxDirectRankIdA < reqPartnerRankId) continue;
                    if (legQualifyInfo.maxDirectRankIdB < reqPartnerRankId) continue;
                } else {
                    if (legQualifyInfo.maxSubRankIdA < reqPartnerRankId) continue;
                    if (legQualifyInfo.maxSubRankIdB < reqPartnerRankId) continue;
                }
            }

            achievedRank = rName;
        }

        return achievedRank;
    };

    // 4. 전체 회원의 기수별 연속 4기수 슬라이딩 윈도우 평가 및 실제 달성 직급(GUEST -> MANIA -> DIRECTOR...) 동기화
    window.computeAllMembersTeamBonusByPeriod = function(allSales, backendMembersMap) {
        const isVjMode = (window.currentCanvasMode === 'vj');
        const allMembers = typeof window.getAllCombinedMembersList === 'function'
            ? window.getAllCombinedMembersList(backendMembersMap)
            : (typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : []);

        const salesByMember = new Map();
        let minGlobalKey = '';
        let maxGlobalKey = '';

        (allSales ? allSales : []).forEach(function(s) {
            if (!s) return;
            const rawMid = String(s.member_id ? s.member_id : (s.memberId ? s.memberId : (s.id ? s.id : ''))).trim();
            if (!rawMid) return;

            const upperMid = rawMid.toUpperCase();
            if (isVjMode && upperMid.indexOf('VK-') === 0) return;
            if (!isVjMode && upperMid.indexOf('VJ-') === 0) return;

            const midNorm = normId(rawMid);
            if (!midNorm) return;

            const rawDate = s.transaction_date ? s.transaction_date : (s.sales_date ? s.sales_date : (s.buy_date ? s.buy_date : (s.date ? s.date : '')));
            const pInfo = typeof window.getPeriodInfoFromDate === 'function' ? window.getPeriodInfoFromDate(rawDate) : null;
            if (!pInfo) return;

            if (typeof window.getHeaderPeriodRange === 'function') {
                const range = window.getHeaderPeriodRange();
                const cleanD = typeof window.cleanDateStr === 'function' ? window.cleanDateStr(rawDate) : String(rawDate).slice(0, 10);
                if (range && range.end && cleanD > range.end) return;
            }

            const cvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv ? s.cv : s.sales_cv) : Number(s.cv ? s.cv : 0);
            const pvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv ? s.pv : s.sales_pv) : Number(s.pv ? s.pv : 0);
            if (cvVal <= 0 && pvVal <= 0) return;

            if (!minGlobalKey) minGlobalKey = pInfo.sortOrderKey;
            else if (pInfo.sortOrderKey < minGlobalKey) minGlobalKey = pInfo.sortOrderKey;

            if (!maxGlobalKey) maxGlobalKey = pInfo.sortOrderKey;
            else if (pInfo.sortOrderKey > maxGlobalKey) maxGlobalKey = pInfo.sortOrderKey;

            if (!salesByMember.has(midNorm)) salesByMember.set(midNorm, []);
            salesByMember.get(midNorm).push({ pInfo: pInfo, cv: cvVal, pv: pvVal });
        });

        const sortedGlobalKeys = (minGlobalKey && maxGlobalKey)
            ? window.buildContinuousPeriodKeys(minGlobalKey, maxGlobalKey)
            : ['2026-11-2'];

        const teamBonusMap = new Map();
        const computedRankCache = loadComputedRankCache();

        const membersBottomUp = allMembers.slice().sort(function(a, b) {
            return Number(b.generation ? b.generation : 0) - Number(a.generation ? a.generation : 0);
        });

        membersBottomUp.forEach(function(m) {
            if (!m) return;
            if (!m.id) return;
            const mNorm = normId(m.id);
            const foundNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(m.id) : null;
            const treeNode = foundNode ? foundNode : m;
            const subSets = typeof window.getSublinePartnerSets === 'function' ? window.getSublinePartnerSets(treeNode) : { setA: new Set(), setB: new Set() };
            const setA = subSets.setA;
            const setB = subSets.setB;

            const directRecMap = typeof window.getDirectRecommendedPartnersMap === 'function' ? window.getDirectRecommendedPartnersMap(treeNode) : new Map();
            const directRecNormSet = new Set(Array.from(directRecMap.keys()).map(function(k) { return normId(k); }));

            const mPeriodBuckets = {};
            let selfTotalPV = 0;
            const selfSales = salesByMember.get(mNorm);
            if (selfSales) {
                selfSales.forEach(function(item) {
                    selfTotalPV += item.pv;
                    const sk = item.pInfo.sortOrderKey;
                    if (!mPeriodBuckets[sk]) {
                        mPeriodBuckets[sk] = { sortOrderKey: sk, backendKey: item.pInfo.backendKey, periodLabel: item.pInfo.periodLabel, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0, self_pv: 0 };
                    }
                    mPeriodBuckets[sk].self_pv = (mPeriodBuckets[sk].self_pv ? mPeriodBuckets[sk].self_pv : 0) + item.pv;
                });
            }

            setA.forEach(function(subNorm) {
                const list = salesByMember.get(normId(subNorm));
                if (!list) return;
                list.forEach(function(item) {
                    const sk = item.pInfo.sortOrderKey;
                    if (!mPeriodBuckets[sk]) {
                        mPeriodBuckets[sk] = { sortOrderKey: sk, backendKey: item.pInfo.backendKey, periodLabel: item.pInfo.periodLabel, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0, self_pv: 0 };
                    }
                    mPeriodBuckets[sk].a_cv += item.cv;
                    mPeriodBuckets[sk].a_pv += item.pv;
                });
            });

            setB.forEach(function(subNorm) {
                const list = salesByMember.get(normId(subNorm));
                if (!list) return;
                list.forEach(function(item) {
                    const sk = item.pInfo.sortOrderKey;
                    if (!mPeriodBuckets[sk]) {
                        mPeriodBuckets[sk] = { sortOrderKey: sk, backendKey: item.pInfo.backendKey, periodLabel: item.pInfo.periodLabel, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0, self_pv: 0 };
                    }
                    mPeriodBuckets[sk].b_cv += item.cv;
                    mPeriodBuckets[sk].b_pv += item.pv;
                });
            });

            let prevA = 0;
            let prevB = 0;
            let accAPV = 0;
            let accBPV = 0;
            let accSelfPV = 0;

            const rawInitRank = String(m.rank ? m.rank : (m.rank_name ? m.rank_name : 'GUEST')).trim().toUpperCase();
            let highestRankAchieved = 'GUEST';
            if (selfTotalPV >= 700000) {
                highestRankAchieved = 'MANIA';
            } else if (selfTotalPV >= 70000) {
                highestRankAchieved = (rawInitRank === 'GUEST' ? 'MEMBER' : (rawInitRank === 'MEMBER' ? 'MEMBER' : 'MANIA'));
            } else {
                highestRankAchieved = (rawInitRank === 'GUEST' ? 'GUEST' : (rawInitRank === 'MEMBER' ? 'MEMBER' : 'MANIA'));
            }

            const recent4Window = [];
            const memberPeriodResult = {};

            sortedGlobalKeys.forEach(function(k) {
                const parts = k.split('-');
                const defaultBackendKey = parts[0] + '-' + parts[1] + '-' + (parts[2] === '1' ? '전' : '후');
                const b = mPeriodBuckets[k] ? mPeriodBuckets[k] : { sortOrderKey: k, backendKey: defaultBackendKey, a_cv: 0, b_cv: 0, a_pv: 0, b_pv: 0, self_pv: 0 };

                accAPV += b.a_pv;
                accBPV += b.b_pv;
                accSelfPV += (b.self_pv ? b.self_pv : 0);

                recent4Window.push({ a_pv: b.a_pv ? b.a_pv : 0, b_pv: b.b_pv ? b.b_pv : 0 });
                if (recent4Window.length > 4) recent4Window.shift();

                const recent4APV = recent4Window.reduce(function(sum, item) { return sum + item.a_pv; }, 0);
                const recent4BPV = recent4Window.reduce(function(sum, item) { return sum + item.b_pv; }, 0);

                const legQualifyInfo = typeof window.getLegPartnerQualificationInfo === 'function'
                    ? window.getLegPartnerQualificationInfo(treeNode, setA, setB, directRecNormSet, k, teamBonusMap)
                    : null;

                const effectiveSelfPV = Math.max(accSelfPV, selfTotalPV);

                const evaluatedRank = window.resolveHistoricalRank(
                    treeNode, k, b.backendKey ? b.backendKey : defaultBackendKey, backendMembersMap,
                    accAPV, accBPV, recent4APV, recent4BPV, legQualifyInfo, effectiveSelfPV
                );

                if (window.getDbRankLevel(evaluatedRank) > window.getDbRankLevel(highestRankAchieved)) {
                    highestRankAchieved = evaluatedRank;
                }
                const histRank = highestRankAchieved;

                const tRate = window.getTeamBonusRate(histRank);
                const tCap = window.getTeamBonusCap(histRank);

                const sumA = prevA + b.a_cv;
                const sumB = prevB + b.b_cv;
                const deduct = Math.min(sumA, sumB);
                prevA = sumA - deduct;
                prevB = sumB - deduct;

                let tb = 0;
                if (deduct > 0 && tRate > 0) {
                    tb = Math.floor(deduct * tRate);
                    if (tCap !== null && tb > tCap) tb = tCap;
                }

                memberPeriodResult[k] = {
                    teamBonus: tb,
                    matchedCV: deduct,
                    accAPV: accAPV,
                    accBPV: accBPV,
                    recent4APV: recent4APV,
                    recent4BPV: recent4BPV,
                    historicalRank: histRank
                };
            });

            if (highestRankAchieved && treeNode) {
                treeNode.rank = highestRankAchieved;
                treeNode.rank_name = highestRankAchieved;
                m.rank = highestRankAchieved;
                m.rank_name = highestRankAchieved;
                computedRankCache[modeSafeCacheKey(m.id)] = highestRankAchieved;
            }

            teamBonusMap.set(mNorm, memberPeriodResult);
        });

        saveComputedRankCache(computedRankCache);

        const rankNames = ['GUEST', 'MEMBER', 'MANIA', 'DIRECTOR', 'EMERALD', 'DIAMOND', 'GREEN DIAMOND', 'BLUE DIAMOND', 'RED DIAMOND', 'CROWN'];
        const rankCssClasses = ['rank-guest', 'rank-member', 'rank-mania', 'rank-director', 'rank-emerald', 'rank-diamond', 'rank-green-diamond', 'rank-blue-diamond', 'rank-red-diamond', 'rank-crown'];

        document.querySelectorAll('.node-card').forEach(function(card) {
            const cId = card.getAttribute('data-member-id') ? card.getAttribute('data-member-id') : (card.id ? card.id.replace(/^card_/, '') : '');
            if (!cId) return;
            const node = typeof window.findMemberNode === 'function' ? window.findMemberNode(cId) : null;
            if (!node) return;
            if (!node.rank) return;
            const actualRank = String(node.rank).trim().toUpperCase();

            const targetClass = 'rank-' + actualRank.toLowerCase().replace(/\s+/g, '-');
            if (!card.classList.contains(targetClass)) {
                rankCssClasses.forEach(function(cls) { card.classList.remove(cls); });
                card.classList.add(targetClass);
            }
            card.setAttribute('data-rank', actualRank);

            card.querySelectorAll('.t-common, div, span').forEach(function(el) {
                if (el.children.length === 0 && el.innerText) {
                    const txt = el.innerText.trim().toUpperCase();
                    if (rankNames.indexOf(txt) !== -1 && txt !== actualRank) {
                        el.innerText = actualRank;
                    }
                }
            });
        });

        return teamBonusMap;
    };

    // 5. 계보도 카드 우측 상단 [승급] / [품위유지] 배지도 4기수 제한 기준을 동일하게 적용
    window.evaluateMemberCardBadgeStatus = function(memberId) {
        const res = {
            showPromoBadge: false, showMaintBadge: false,
            promoPct: 0, promoTargetRank: '', promoCurrPV: 0, promoReqPV: 0,
            maintPct: 0, maintCurrVal: 0, maintReqVal: 0, maintUnit: 'CV'
        };
        if (!memberId) return res;
        if (typeof window.findMemberNode !== 'function') return res;

        let thresholdPct = parseInt(localStorage.getItem('bs_badge_threshold_pct') ? localStorage.getItem('bs_badge_threshold_pct') : '80', 10);
        if (isNaN(thresholdPct) ? true : (thresholdPct < 10)) thresholdPct = 80;

        const mNode = window.findMemberNode(memberId);
        if (!mNode) return res;

        const mNorm = normId(memberId);
        const currRank = String(mNode.rank ? mNode.rank : (mNode.rank_name ? mNode.rank_name : 'MANIA')).trim().toUpperCase();
        const currLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(currRank) : 0;
        const dbRanks = Array.isArray(window.dbRanksSorted) ? window.dbRanksSorted : [];
        const foundNext = dbRanks.find(function(r) { return Number(r.rank_level ? r.rank_level : 0) > currLevel && Number(r.minor_leg_pv ? r.minor_leg_pv : 0) > 0; });
        const nextRank = foundNext ? foundNext : { rank_name: 'EMERALD', minor_leg_pv: 14000000, period_type: 'RECENT_4' };

        const reqMinorPV = Number(nextRank.minor_leg_pv ? nextRank.minor_leg_pv : 0);
        const nextRankName = String(nextRank.rank_name ? nextRank.rank_name : 'NEXT').toUpperCase();
        const pType = String(nextRank.period_type ? nextRank.period_type : '').toUpperCase();
        const isTermRestricted = Boolean(pType === 'RECENT_4' ? true : (nextRankName === 'DIRECTOR' ? true : (nextRankName === 'EMERALD')));

        let evalMinorPV = 0;
        if (window.lastAllMembersTeamBonusMap instanceof Map && window.lastAllMembersTeamBonusMap.has(mNorm)) {
            const pMap = window.lastAllMembersTeamBonusMap.get(mNorm);
            const keys = Object.keys(pMap).sort();
            if (keys.length > 0) {
                const lastData = pMap[keys[keys.length - 1]];
                if (lastData) {
                    evalMinorPV = isTermRestricted
                        ? Math.min(lastData.recent4APV ? lastData.recent4APV : 0, lastData.recent4BPV ? lastData.recent4BPV : 0)
                        : Math.min(lastData.accAPV ? lastData.accAPV : 0, lastData.accBPV ? lastData.accBPV : 0);
                }
            }
        }

        if (reqMinorPV > 0) {
            res.promoPct = Math.floor((evalMinorPV / reqMinorPV) * 100);
            res.promoTargetRank = nextRankName;
            res.promoCurrPV = evalMinorPV;
            res.promoReqPV = reqMinorPV;
            res.showPromoBadge = (res.promoPct >= thresholdPct);
        }

        if (typeof window.computeUnifiedDignityMetrics === 'function') {
            const dInfo = window.computeUnifiedDignityMetrics(memberId);
            if (dInfo && dInfo.isEligibleRank) {
                res.maintPct = dInfo.maintPct;
                res.maintCurrVal = dInfo.totalRecognizedCV;
                res.maintReqVal = dInfo.reqMaintCV;
                res.showMaintBadge = (dInfo.maintPct >= thresholdPct);
            }
        }
        return res;
    };

    // 6. 품위유지 달성 등급 판정 헬퍼 복원
    window.getDbRequiredMaintCV = function(rankName) {
        const rUpper = String(rankName ? rankName : '').trim().toUpperCase();
        if (!rUpper) return 0;
        if (rUpper === 'GUEST' ? true : (rUpper === 'MEMBER' ? true : (rUpper === 'MANIA'))) return 0;
        if (window.dbRankMaintenancePolicies && window.dbRankMaintenancePolicies[rUpper] && window.dbRankMaintenancePolicies[rUpper].reqSmallCv > 0) {
            return Number(window.dbRankMaintenancePolicies[rUpper].reqSmallCv);
        }
        const fallbackMap = {
            'DIRECTOR': 2100000,
            'EMERALD': 3500000,
            'DIAMOND': 10000000,
            'GREEN DIAMOND': 19000000,
            'BLUE DIAMOND': 34000000,
            'RED DIAMOND': 65000000,
            'CROWN': 135000000
        };
        return fallbackMap[rUpper] ? fallbackMap[rUpper] : 0;
    };

    window.evaluateMaintAchievedRank = function(currRank, recognizedCV) {
        const currUpper = String(currRank ? currRank : 'MANIA').trim().toUpperCase();
        const currLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(currUpper) : 0;
        const dbRanks = (Array.isArray(window.dbRanksSorted) && window.dbRanksSorted.length > 0)
            ? window.dbRanksSorted
            : [
                { rank_name: 'DIRECTOR', rank_level: 4 },
                { rank_name: 'EMERALD', rank_level: 5 },
                { rank_name: 'DIAMOND', rank_level: 6 },
                { rank_name: 'GREEN DIAMOND', rank_level: 7 },
                { rank_name: 'BLUE DIAMOND', rank_level: 8 },
                { rank_name: 'RED DIAMOND', rank_level: 9 },
                { rank_name: 'CROWN', rank_level: 10 }
            ];

        const maintTiers = [];
        dbRanks.forEach(function(r) {
            const rName = String(r.rank_name ? r.rank_name : '').trim().toUpperCase();
            const rLv = Number(r.rank_level ? r.rank_level : (typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(rName) : 0));
            const reqCV = window.getDbRequiredMaintCV(rName);
            if (reqCV > 0) {
                maintTiers.push({ rankName: rName, rankLevel: rLv, reqCV: reqCV });
            }
        });

        maintTiers.sort(function(a, b) { return a.reqCV - b.reqCV; });

        let achievedTier = null;
        for (let i = 0; i < maintTiers.length; i++) {
            const tier = maintTiers[i];
            if (currLevel > 0 && tier.rankLevel > 0 && tier.rankLevel > currLevel) continue;
            if (recognizedCV >= tier.reqCV) {
                achievedTier = tier;
            }
        }

        return {
            isAchieved: achievedTier !== null,
            achievedRank: achievedTier ? achievedTier.rankName : '없음',
            achievedReqCV: achievedTier ? achievedTier.reqCV : 0
        };
    };

    // 7. 비지네스 내비게이터 전체 상세 화면(①②③ 승급조건 + 본인내역 + 소실적/대실적 하이라이트 마킹 하위내역 + 품위유지 달성 현황)
    window.renderBusinessNavigator = async function(targetMemberId, optDoc) {
        const popup = window.bizNavPopupWindow;
        const pDoc = optDoc ? optDoc : ((popup && !popup.closed) ? popup.document : document);
        if (!pDoc) return;

        const bodyEl = pDoc.getElementById('bizNavBody');
        const badgeEl = pDoc.getElementById('bizNavTargetBadge');
        if (!bodyEl) return;

        if (typeof window.loadDbCompensationRates === 'function') {
            try { await window.loadDbCompensationRates(); } catch (e) {}
        }

        const defaultRoot = typeof window.getAbsoluteTopRoot === 'function' ? window.getAbsoluteTopRoot() : null;
        const targetId = targetMemberId ? targetMemberId : (window.currentSelectedId ? window.currentSelectedId : (defaultRoot ? defaultRoot.id : 'VK-1199464'));
        const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(targetId) : null;
        if (!mNode) {
            bodyEl.innerHTML = '<div style="padding:30px; text-align:center; color:#9ca3af;">회원 정보를 찾을 수 없습니다. (' + targetId + ')</div>';
            return;
        }

        const allSales = window.allSalesData ? window.allSalesData : (window.integrated_sales_history ? window.integrated_sales_history : []);
        if (typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
            window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData);
        }

        if (badgeEl) {
            badgeEl.innerHTML = '[' + (mNode.name ? mNode.name : mNode.id) + ' (<b style="font-weight:bold; color:#ffffff;">' + mNode.id + '</b>)]';
        }

        const mNorm = normId(targetId);
        let currRank = String(mNode.rank ? mNode.rank : (mNode.rank_name ? mNode.rank_name : 'MANIA')).trim().toUpperCase();
        if (window.lastAllMembersTeamBonusMap instanceof Map && window.lastAllMembersTeamBonusMap.has(mNorm)) {
            const pMap = window.lastAllMembersTeamBonusMap.get(mNorm);
            const pKeys = Object.keys(pMap).sort();
            if (pKeys.length > 0 && pMap[pKeys[pKeys.length - 1]].historicalRank) {
                currRank = pMap[pKeys[pKeys.length - 1]].historicalRank;
            }
        }

        const currLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(currRank) : 0;
        const dbRanks = Array.isArray(window.dbRanksSorted) ? window.dbRanksSorted : [];

        const foundNext = dbRanks.find(function(r) { return Number(r.rank_level ? r.rank_level : 0) > currLevel && Number(r.minor_leg_pv ? r.minor_leg_pv : 0) > 0; });
        const nextRank = foundNext ? foundNext : { rank_name: 'DIRECTOR', minor_leg_pv: 2100000, period_type: 'RECENT_4', required_partner_rank_id: 3, is_direct_sponsor: 1 };

        const nextRankName = String(nextRank.rank_name ? nextRank.rank_name : 'DIRECTOR').toUpperCase();
        const reqMinorPV = Number(nextRank.minor_leg_pv ? nextRank.minor_leg_pv : 0);

        const reqPartnerRankId = (nextRank.required_partner_rank_id !== null && nextRank.required_partner_rank_id !== undefined && nextRank.required_partner_rank_id !== '')
            ? Number(nextRank.required_partner_rank_id)
            : null;
        const reqPartnerRankObj = (reqPartnerRankId && window.dbRankByIdMap && window.dbRankByIdMap[reqPartnerRankId])
            ? window.dbRankByIdMap[reqPartnerRankId]
            : dbRanks.find(function(r) { return Number(r.rank_id) === reqPartnerRankId; });

        const reqPartnerRank = reqPartnerRankObj ? String(reqPartnerRankObj.rank_name).toUpperCase() : 'MANIA';
        const reqPartnerCountEach = Number(nextRank.required_partner_count ? nextRank.required_partner_count : 1);
        const isDirectSponsorReq = Number(nextRank.is_direct_sponsor ? nextRank.is_direct_sponsor : 0) === 1;

        const pType = String(nextRank.period_type ? nextRank.period_type : '').toUpperCase();
        const isTermRestricted = Boolean(pType === 'RECENT_4' ? true : (nextRankName === 'DIRECTOR' ? true : (nextRankName === 'EMERALD')));

        const subSets = typeof window.getSublinePartnerSets === 'function' ? window.getSublinePartnerSets(mNode) : { setA: new Set(), setB: new Set() };
        const setA = subSets.setA;
        const setB = subSets.setB;

        const directRecMap = typeof window.getDirectRecommendedPartnersMap === 'function' ? window.getDirectRecommendedPartnersMap(mNode) : new Map();
        const directRecNormSet = new Set(Array.from(directRecMap.keys()).map(function(k) { return normId(k); }));

        const cleanFn = typeof window.cleanDateStr === 'function' ? window.cleanDateStr : function(s) { return String(s ? s : '').trim().substring(0, 10); };
        const isVjMode = (window.currentCanvasMode === 'vj');

        let maxDate = '';
        if (typeof window.getHeaderPeriodRange === 'function') {
            const hRange = window.getHeaderPeriodRange();
            if (hRange && hRange.end) maxDate = hRange.end;
        }
        if (!maxDate) {
            (allSales ? allSales : []).forEach(function(s) {
                if (!s) return;
                const d = cleanFn(s.transaction_date ? s.transaction_date : (s.date ? s.date : ''));
                if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > maxDate) maxDate = d;
            });
        }
        if (!maxDate) maxDate = '2026-11-16';

        const anchorPInfo = typeof window.getPeriodInfoFromDate === 'function' ? window.getPeriodInfoFromDate(maxDate) : { sortOrderKey: '2026-11-2', periodLabel: '11-후', startDate: '2026-11-16', endDate: '2026-11-30' };
        const latestSortKey = anchorPInfo ? anchorPInfo.sortOrderKey : '2026-11-2';
        const latestPeriodLabel = anchorPInfo ? anchorPInfo.periodLabel : '11-후';
        const latestStartDate = anchorPInfo ? anchorPInfo.startDate : '2026-11-16';
        const latestEndDate = anchorPInfo ? anchorPInfo.endDate : '2026-11-30';

        let selfTotalPV = 0;
        let selfLastSalesDate = '';
        let selfTermCV = 0;
        let aTotalPV = 0;
        let bTotalPV = 0;

        const termSalesMapA = new Map();
        const termSalesMapB = new Map();

        (allSales ? allSales : []).forEach(function(s) {
            if (!s) return;
            const rawMid = String(s.member_id ? s.member_id : (s.memberId ? s.memberId : (s.id ? s.id : ''))).trim();
            if (!rawMid) return;
            const upperMid = rawMid.toUpperCase();
            if (isVjMode && upperMid.indexOf('VK-') === 0) return;
            if (!isVjMode && upperMid.indexOf('VJ-') === 0) return;

            const sNorm = normId(rawMid);
            if (!sNorm) return;

            const pv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.pv ? s.pv : s.sales_pv) : Number(s.pv ? s.pv : 0);
            const cv = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(s.cv ? s.cv : s.sales_cv) : Number(s.cv ? s.cv : 0);
            const sDate = cleanFn(s.transaction_date ? s.transaction_date : (s.date ? s.date : (s.sales_date ? s.sales_date : '')));

            if (sDate && sDate > latestEndDate) return;

            const isSelf = (sNorm === mNorm);
            const isA = !isSelf && setA.has(sNorm);
            const isB = !isSelf && setB.has(sNorm);

            if (isSelf) {
                selfTotalPV += pv;
                if (sDate && (!selfLastSalesDate ? true : (sDate > selfLastSalesDate))) selfLastSalesDate = sDate;
                if (sDate >= latestStartDate && sDate <= latestEndDate && cv > 0) selfTermCV += cv;
            }

            if (pv > 0 && (isA ? true : isB)) {
                if (isA) aTotalPV += pv;
                else if (isB) bTotalPV += pv;

                const pObj = typeof window.getPeriodInfoFromDate === 'function' ? window.getPeriodInfoFromDate(sDate) : null;
                if (pObj && pObj.sortOrderKey) {
                    if (isA) termSalesMapA.set(pObj.sortOrderKey, (termSalesMapA.get(pObj.sortOrderKey) ? termSalesMapA.get(pObj.sortOrderKey) : 0) + pv);
                    if (isB) termSalesMapB.set(pObj.sortOrderKey, (termSalesMapB.get(pObj.sortOrderKey) ? termSalesMapB.get(pObj.sortOrderKey) : 0) + pv);
                }
            }
        });

        const displaySelfPV = selfTotalPV > 0 ? selfTotalPV : Number(mNode.my_sales_pv ? mNode.my_sales_pv : (mNode.pv ? mNode.pv : 0));
        const rawFallbackDate = mNode.lastSales ? mNode.lastSales : (mNode.joinDate ? mNode.joinDate : '');
        const displayLastSalesDate = selfLastSalesDate ? selfLastSalesDate : (cleanFn(rawFallbackDate) ? cleanFn(rawFallbackDate) : '-');

        const recent4KeyObjs = window.getContinuousRecentNPeriodKeys(latestSortKey, 4);
        let sumLeft4PV = 0;
        let sumRight4PV = 0;
        const recentTerms = recent4KeyObjs.map(function(item) {
            const lPV = termSalesMapA.get(item.sortKey) ? termSalesMapA.get(item.sortKey) : 0;
            const rPV = termSalesMapB.get(item.sortKey) ? termSalesMapB.get(item.sortKey) : 0;
            sumLeft4PV += lPV;
            sumRight4PV += rPV;
            return { label: item.label, leftPV: lPV, rightPV: rPV };
        });

        const evalLeftPV = isTermRestricted ? sumLeft4PV : aTotalPV;
        const evalRightPV = isTermRestricted ? sumRight4PV : bTotalPV;
        const minorPV = Math.min(evalLeftPV, evalRightPV);
        const promoPct = reqMinorPV > 0 ? Math.floor((minorPV / reqMinorPV) * 100) : 0;

        const reqPartnerLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(reqPartnerRank) : 3;
        let dirCountA = 0;
        let dirCountB = 0;
        let firstNodeA = null;
        let firstNodeB = null;

        setA.forEach(function(norm) {
            const n = typeof window.findMemberNode === 'function' ? window.findMemberNode(norm) : null;
            if (!n) return;
            const nNorm = normId(n.id);
            const isDirect = Boolean(directRecNormSet.has(nNorm) ? true : (normId(n.recId ? n.recId : n.recommender_id) === mNorm));
            if (isDirectSponsorReq && !isDirect) return;

            if (!firstNodeA) firstNodeA = n;
            const nLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(n.rank ? n.rank : n.rank_name) : 0;
            if (nLevel >= reqPartnerLevel) {
                dirCountA++;
                if (!firstNodeA ? true : (nLevel > window.getDbRankLevel(firstNodeA.rank ? firstNodeA.rank : firstNodeA.rank_name))) {
                    firstNodeA = n;
                }
            }
        });

        setB.forEach(function(norm) {
            const n = typeof window.findMemberNode === 'function' ? window.findMemberNode(norm) : null;
            if (!n) return;
            const nNorm = normId(n.id);
            const isDirect = Boolean(directRecNormSet.has(nNorm) ? true : (normId(n.recId ? n.recId : n.recommender_id) === mNorm));
            if (isDirectSponsorReq && !isDirect) return;

            if (!firstNodeB) firstNodeB = n;
            const nLevel = typeof window.getDbRankLevel === 'function' ? window.getDbRankLevel(n.rank ? n.rank : n.rank_name) : 0;
            if (nLevel >= reqPartnerLevel) {
                dirCountB++;
                if (!firstNodeB ? true : (nLevel > window.getDbRankLevel(firstNodeB.rank ? firstNodeB.rank : firstNodeB.rank_name))) {
                    firstNodeB = n;
                }
            }
        });

        if (!firstNodeA && mNode.left) firstNodeA = typeof mNode.left === 'object' ? mNode.left : window.findMemberNode(mNode.left);
        if (!firstNodeB && mNode.right) firstNodeB = typeof mNode.right === 'object' ? mNode.right : window.findMemberNode(mNode.right);

        const isPartnerSatisfied = (dirCountA >= reqPartnerCountEach && dirCountB >= reqPartnerCountEach);
        const leftPartner = {
            id: firstNodeA && firstNodeA.id ? firstNodeA.id : '-',
            name: firstNodeA && firstNodeA.name ? firstNodeA.name : '-',
            rank: firstNodeA && firstNodeA.rank ? firstNodeA.rank : '-',
            count: dirCountA
        };
        const rightPartner = {
            id: firstNodeB && firstNodeB.id ? firstNodeB.id : '-',
            name: firstNodeB && firstNodeB.name ? firstNodeB.name : '-',
            rank: firstNodeB && firstNodeB.rank ? firstNodeB.rank : '-',
            count: dirCountB
        };

        const sponsorTypeLabel = isDirectSponsorReq ? '직접추천 파트너 조건' : '하위 육성 파트너 조건';
        const pvLackText = minorPV >= reqMinorPV
            ? '✓ 달성 완료'
            : '부족: -' + (reqMinorPV - minorPV).toLocaleString('ko-KR') + ' PV';
        const pvLackColor = minorPV >= reqMinorPV ? '#10b981' : '#ef4444';
        const partnerCondColor = isPartnerSatisfied ? '#10b981' : '#ef4444';
        const partnerCondText = isPartnerSatisfied
            ? '✓ 충족 완료 (좌:' + dirCountA + ' / 우:' + dirCountB + ')'
            : '현재 (좌:' + dirCountA + ' / 우:' + dirCountB + ')';

        const promoRequirementsCardHtml = [
            '<div style="background:#1f2937; border:1px solid #374151; border-radius:8px; padding:14px; margin-bottom:12px;">',
            '    <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid #374151;">',
            '        <div>',
            '            <div style="font-size:12px; font-weight:bold; color:#9ca3af; margin-bottom:3px;">기준기수 : ' + latestPeriodLabel + ' (' + latestStartDate + ' ~ ' + latestEndDate + ')</div>',
            '            <div style="font-size:15px; font-weight:bold; color:#ffffff;">승급 목표 : <span style="color:#10b981;">' + currRank + '</span> ➔ <span style="color:#60a5fa;">' + nextRankName + '</span></div>',
            '        </div>',
            '        <div style="text-align:right;">',
            '            <span style="background:#374151; color:#ffffff; font-size:12px; font-weight:bold; padding:4px 10px; border-radius:4px;">소실적 달성률: <b style="color:#fbbf24;">' + promoPct + '%</b></span>',
            '        </div>',
            '    </div>',
            '    <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; text-align:center; font-size:12px;">',
            '        <div style="background:#111827; border:1px solid #374151; border-radius:6px; padding:10px;">',
            '            <div style="color:#9ca3af; font-size:11px; margin-bottom:4px;">① 소실적 목표 PV</div>',
            '            <div style="color:#ffffff; font-weight:bold; font-size:13px;">' + reqMinorPV.toLocaleString('ko-KR') + ' PV</div>',
            '            <div style="color:' + pvLackColor + '; font-size:11px; margin-top:4px; font-weight:bold;">' + pvLackText + '</div>',
            '        </div>',
            '        <div style="background:#111827; border:1px solid #374151; border-radius:6px; padding:10px;">',
            '            <div style="color:#9ca3af; font-size:11px; margin-bottom:4px;">② ' + sponsorTypeLabel + '</div>',
            '            <div style="color:#ffffff; font-weight:bold; font-size:12px;">좌/우 각 ' + reqPartnerRank + ' ' + reqPartnerCountEach + '명</div>',
            '            <div style="color:' + partnerCondColor + '; font-size:11px; margin-top:4px; font-weight:bold;">' + partnerCondText + '</div>',
            '        </div>',
            '        <div style="background:#111827; border:1px solid #374151; border-radius:6px; padding:10px;">',
            '            <div style="color:#9ca3af; font-size:11px; margin-bottom:4px;">③ 적용 기준 규정</div>',
            '            <div style="color:#fbbf24; font-weight:bold; font-size:12.5px;">' + (isTermRestricted ? '4기수 제한 적용' : '전체 누적 인정') + '</div>',
            '            <div style="color:#9ca3af; font-size:10.5px; margin-top:4px;">' + (isTermRestricted ? '연속 4개 기수 합산 (누적: 좌 ' + aTotalPV.toLocaleString('ko-KR') + ' / 우 ' + bTotalPV.toLocaleString('ko-KR') + ')' : '기간 제한 없음 (무한 누적)') + '</div>',
            '        </div>',
            '    </div>',
            '</div>'
        ].join('\n');

        let mainContentHtml = '';

        const isLeftMinor = evalLeftPV < evalRightPV;
        const isRightMinor = evalRightPV < evalLeftPV;
        const isEqualLeg = (evalLeftPV === evalRightPV && evalLeftPV > 0);

        const minorBadgeHtml = '<span style="display:inline-block; background:#dc2626; color:#ffffff; font-size:10.5px; font-weight:800; padding:2px 6px; border-radius:4px; margin-right:6px; border:1px solid #fca5a5; box-shadow:0 0 8px rgba(239,68,68,0.45); vertical-align:middle;">🎯 소실적</span>';
        const majorBadgeHtml = '<span style="display:inline-block; background:#1e3a8a; color:#93c5fd; font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; margin-right:6px; border:1px solid #3b82f6; vertical-align:middle;">대실적</span>';
        const equalBadgeHtml = '<span style="display:inline-block; background:#065f46; color:#6ee7b7; font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; margin-right:6px; border:1px solid #10b981; vertical-align:middle;">동률(매칭)</span>';

        const leftSumBadge = isLeftMinor ? minorBadgeHtml : (isRightMinor ? majorBadgeHtml : (isEqualLeg ? equalBadgeHtml : ''));
        const rightSumBadge = isRightMinor ? minorBadgeHtml : (isLeftMinor ? majorBadgeHtml : (isEqualLeg ? equalBadgeHtml : ''));

        const leftSumBg = isLeftMinor ? 'rgba(239, 68, 68, 0.16)' : '#111827';
        const rightSumBg = isRightMinor ? 'rgba(239, 68, 68, 0.16)' : '#111827';
        const leftSumColor = isLeftMinor ? '#fbbf24' : '#60a5fa';
        const rightSumColor = isRightMinor ? '#fbbf24' : '#10b981';

        const leftRowPvBg = isLeftMinor ? 'rgba(239, 68, 68, 0.08)' : 'transparent';
        const rightRowPvBg = isRightMinor ? 'rgba(239, 68, 68, 0.08)' : 'transparent';
        const leftRowPvColor = isLeftMinor ? '#fde68a' : '#ffffff';
        const rightRowPvColor = isRightMinor ? '#fde68a' : '#ffffff';

        if (isTermRestricted) {
            const termRowsHtml = recentTerms.map(function(t) {
                const leftPrefix = (isLeftMinor && t.leftPV > 0) ? '<span style="color:#f87171; font-size:10px; margin-right:4px;">▸</span>' : '';
                const rightPrefix = (isRightMinor && t.rightPV > 0) ? '<span style="color:#f87171; font-size:10px; margin-right:4px;">▸</span>' : '';

                return [
                    '<div style="display:flex; border-bottom:1px solid #374151; font-size:12px;">',
                    '    <div style="width:135px; padding:8px 12px; background:#1f2937; color:' + (isLeftMinor ? '#fca5a5' : '#9ca3af') + '; font-weight:bold; border-right:1px solid #374151;">' + t.label + ' (좌)</div>',
                    '    <div style="flex:1; padding:8px 12px; background:' + leftRowPvBg + '; color:' + leftRowPvColor + '; text-align:right; font-weight:bold; border-right:1px solid #374151;">' + leftPrefix + t.leftPV.toLocaleString('ko-KR') + ' PV</div>',
                    '    <div style="width:135px; padding:8px 12px; background:#1f2937; color:' + (isRightMinor ? '#fca5a5' : '#9ca3af') + '; font-weight:bold; border-right:1px solid #374151;">' + t.label + ' (우)</div>',
                    '    <div style="flex:1; padding:8px 12px; background:' + rightRowPvBg + '; color:' + rightRowPvColor + '; text-align:right; font-weight:bold;">' + rightPrefix + t.rightPV.toLocaleString('ko-KR') + ' PV</div>',
                    '</div>'
                ].join('\n');
            }).join('\n');

            mainContentHtml = [
                '<div style="border:1px solid #374151; border-radius:8px; overflow:hidden; margin-bottom:12px; background:#1f2937;">',
                '    <div style="background:#111827; padding:8px; text-align:center; font-weight:bold; color:#ffffff; border-bottom:1px solid #374151;">본인내역</div>',
                '    <div style="display:flex; font-size:12px;">',
                '        <div style="width:135px; padding:10px 12px; background:#1f2937; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">본인누적매출</div>',
                '        <div style="flex:1; padding:10px 12px; color:#ffffff; font-weight:bold; text-align:right; border-right:1px solid #374151;">' + displaySelfPV.toLocaleString('ko-KR') + ' PV</div>',
                '        <div style="width:135px; padding:10px 12px; background:#1f2937; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">최근매출일자</div>',
                '        <div style="flex:1; padding:10px 12px; color:#ffffff; font-weight:bold; text-align:center;">' + displayLastSalesDate + '</div>',
                '    </div>',
                '</div>',
                '<div style="border:1px solid #374151; border-radius:8px; overflow:hidden; margin-bottom:12px; background:#1f2937;">',
                '    <div style="background:#111827; padding:8px; text-align:center; font-weight:bold; color:#ffffff; border-bottom:1px solid #374151;">하위내역 (최근 4기수 제한 실적 합산)</div>',
                '    <div style="display:flex; background:#111827; border-bottom:1px solid #374151; font-weight:bold; font-size:12px;">',
                '        <div style="width:135px; padding:10px 12px; color:' + leftSumColor + '; background:' + leftSumBg + '; border-right:1px solid #374151;">4기수 합계 (좌측)</div>',
                '        <div style="flex:1; padding:10px 12px; color:' + leftSumColor + '; background:' + leftSumBg + '; text-align:right; border-right:1px solid #374151;">' + leftSumBadge + sumLeft4PV.toLocaleString('ko-KR') + ' PV</div>',
                '        <div style="width:135px; padding:10px 12px; color:' + rightSumColor + '; background:' + rightSumBg + '; border-right:1px solid #374151;">4기수 합계 (우측)</div>',
                '        <div style="flex:1; padding:10px 12px; color:' + rightSumColor + '; background:' + rightSumBg + '; text-align:right;">' + rightSumBadge + sumRight4PV.toLocaleString('ko-KR') + ' PV</div>',
                '    </div>',
                '    <div style="display:flex; border-bottom:1px solid #374151; font-size:12px;">',
                '        <div style="width:135px; padding:8px 12px; background:#111827; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">직추천(후원라인 좌)</div>',
                '        <div style="flex:1; padding:8px 12px; color:#ffffff; font-weight:bold; border-right:1px solid #374151;">' + leftPartner.name + ' (' + leftPartner.id + ')</div>',
                '        <div style="width:135px; padding:8px 12px; background:#111827; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">직추천(후원라인 우)</div>',
                '        <div style="flex:1; padding:8px 12px; color:#ffffff; font-weight:bold;">' + rightPartner.name + ' (' + rightPartner.id + ')</div>',
                '    </div>',
                termRowsHtml,
                '</div>'
            ].join('\n');
        } else {
            const remainLeftPV = Math.max(0, reqMinorPV - aTotalPV);
            const remainRightPV = Math.max(0, reqMinorPV - bTotalPV);
            mainContentHtml = [
                '<div style="border:1px solid #374151; border-radius:8px; overflow:hidden; margin-bottom:12px; background:#1f2937; font-size:12px;">',
                '    <div style="background:#111827; padding:8px; text-align:center; font-weight:bold; color:#ffffff; border-bottom:1px solid #374151;">전체누적 PV (무한 누적 기준)</div>',
                '    <div style="display:flex; align-items:center; text-align:center; border-bottom:1px solid #374151;">',
                '        <div style="width:80px; padding:10px; background:#111827; color:' + leftSumColor + '; font-weight:bold; border-right:1px solid #374151;">좌(A)</div>',
                '        <div style="flex:1; padding:10px; background:' + leftSumBg + '; color:' + leftSumColor + '; font-weight:bold; font-size:13px; border-right:1px solid #374151;">' + leftSumBadge + aTotalPV.toLocaleString('ko-KR') + ' PV</div>',
                '        <div style="width:80px; padding:10px; background:#111827; color:' + rightSumColor + '; font-weight:bold; border-right:1px solid #374151;">우(B)</div>',
                '        <div style="flex:1; padding:10px; background:' + rightSumBg + '; color:' + rightSumColor + '; font-weight:bold; font-size:13px;">' + rightSumBadge + bTotalPV.toLocaleString('ko-KR') + ' PV</div>',
                '    </div>',
                '    <div style="background:#111827; padding:8px; text-align:center; font-weight:bold; color:#ffffff; border-bottom:1px solid #374151;">' + nextRankName + ' 승급까지 부족 PV</div>',
                '    <div style="display:flex; align-items:center; text-align:center;">',
                '        <div style="width:80px; padding:10px; background:#111827; color:#ffffff; font-weight:bold; border-right:1px solid #374151;">좌(A)</div>',
                '        <div style="flex:1; padding:10px; background:' + leftRowPvBg + '; color:' + (remainLeftPV === 0 ? '#10b981' : '#ef4444') + '; font-weight:bold; font-size:13px; border-right:1px solid #374151;">' + (remainLeftPV === 0 ? '충족 완료' : '-' + remainLeftPV.toLocaleString('ko-KR') + ' PV') + '</div>',
                '        <div style="width:80px; padding:10px; background:#111827; color:#ffffff; font-weight:bold; border-right:1px solid #374151;">우(B)</div>',
                '        <div style="flex:1; padding:10px; background:' + rightRowPvBg + '; color:' + (remainRightPV === 0 ? '#10b981' : '#ef4444') + '; font-weight:bold; font-size:13px;">' + (remainRightPV === 0 ? '충족 완료' : '-' + remainRightPV.toLocaleString('ko-KR') + ' PV') + '</div>',
                '    </div>',
                '</div>'
            ].join('\n');
        }

        const reqMaintCV = window.getDbRequiredMaintCV(currRank);
        let minorSubTermCV = 0;
        const isCurrentSelectedTarget = (normId(targetId) === normId(window.currentSelectedId));
        if (isCurrentSelectedTarget && Array.isArray(window.perfData) && window.perfData.length > 0) {
            minorSubTermCV = Number(window.perfData[0].matchedCV ? window.perfData[0].matchedCV : 0);
        } else if (window.lastAllMembersTeamBonusMap instanceof Map && window.lastAllMembersTeamBonusMap.has(mNorm)) {
            const pMap = window.lastAllMembersTeamBonusMap.get(mNorm);
            if (pMap[latestSortKey]) {
                minorSubTermCV = Number(pMap[latestSortKey].matchedCV ? pMap[latestSortKey].matchedCV : 0);
            }
        }

        const totalRecognizedMaintCV = minorSubTermCV + selfTermCV;
        const maintPct = reqMaintCV > 0 ? Math.min(100, Math.floor((totalRecognizedMaintCV / reqMaintCV) * 100)) : 0;
        const maintDiffCV = Math.max(0, reqMaintCV - totalRecognizedMaintCV);

        const maintEval = window.evaluateMaintAchievedRank(currRank, totalRecognizedMaintCV);
        const maintStatusText = maintEval.isAchieved
            ? '달성직급: ' + maintEval.achievedRank + ' (달성)'
            : '달성직급: 없음 (미달성)';
        const maintStatusColor = maintEval.isAchieved ? '#10b981' : '#ef4444';

        const maintHtml = [
            '<div style="border:1px solid #374151; border-radius:8px; overflow:hidden; background:#1f2937; padding:14px;">',
            '    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid #374151;">',
            '        <span style="font-size:13px; font-weight:bold; color:#ffffff;">[' + currRank + '] 품위유지 등급 달성 현황 (기준기수: ' + latestPeriodLabel + ')</span>',
            '        <div style="display:flex; align-items:center; gap:8px;">',
            '            <span style="font-size:11.5px; font-weight:bold; color:' + maintStatusColor + ';">' + maintStatusText + '</span>',
            '            <span style="background:#374151; color:#ffffff; font-size:11px; font-weight:bold; padding:4px 8px; border-radius:4px;">달성률: ' + maintPct + '%</span>',
            '        </div>',
            '    </div>',
            '    <div style="border:1px solid #374151; border-radius:6px; overflow:hidden; margin-bottom:10px; background:#111827;">',
            '        <div style="background:#111827; padding:6px 8px; text-align:center; font-weight:bold; font-size:11.5px; color:#ffffff; border-bottom:1px solid #374151;">본인 당기 매출 내역</div>',
            '        <div style="display:flex; font-size:12px;">',
            '            <div style="width:135px; padding:9px 12px; background:#1f2937; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">당기 본인 CV</div>',
            '            <div style="flex:1; padding:9px 12px; color:#ffffff; font-weight:bold; text-align:right; border-right:1px solid #374151;">' + selfTermCV.toLocaleString('ko-KR') + ' CV</div>',
            '            <div style="width:135px; padding:9px 12px; background:#1f2937; color:#9ca3af; font-weight:bold; border-right:1px solid #374151;">최근 매출일자</div>',
            '            <div style="flex:1; padding:9px 12px; color:#ffffff; font-weight:bold; text-align:center;">' + displayLastSalesDate + '</div>',
            '        </div>',
            '    </div>',
            '    <div style="display:grid; grid-template-columns: 1fr 1.6fr 1fr; gap:10px; text-align:center; font-size:12px; background:#111827; padding:12px; border-radius:6px; border:1px solid #374151;">',
            '        <div style="display:flex; flex-direction:column; justify-content:center;">',
            '            <div style="color:#9ca3af; margin-bottom:4px; font-size:11px; font-weight:bold;">[' + currRank + '] 유지 기준 CV</div>',
            '            <div style="color:#ffffff; font-weight:bold; font-size:13px;">' + reqMaintCV.toLocaleString('ko-KR') + ' CV</div>',
            '        </div>',
            '        <div style="border-left:1px solid #374151; border-right:1px solid #374151; padding:0 8px; display:flex; flex-direction:column; justify-content:center;">',
            '            <div style="color:#9ca3af; margin-bottom:4px; font-size:11px; font-weight:bold;">해당기수 인정 소실적 CV</div>',
            '            <div style="color:#60a5fa; font-weight:bold; font-size:13px; margin-bottom:2px;">' + totalRecognizedMaintCV.toLocaleString('ko-KR') + ' CV</div>',
            '            <div style="color:#9ca3af; font-size:10.5px;">(하위공제: <b style="color:#fff;">' + minorSubTermCV.toLocaleString('ko-KR') + '</b> + 본인: <b style="color:#fff;">' + selfTermCV.toLocaleString('ko-KR') + '</b>)</div>',
            '        </div>',
            '        <div style="display:flex; flex-direction:column; justify-content:center;">',
            '            <div style="color:#9ca3af; margin-bottom:4px; font-size:11px; font-weight:bold;">품위유지 부족분 CV</div>',
            '            <div style="color:' + (maintDiffCV === 0 && reqMaintCV > 0 ? '#10b981' : '#ef4444') + '; font-weight:bold; font-size:13px;">' + (reqMaintCV === 0 ? '해당 없음' : (maintDiffCV === 0 ? '✓ 유지 달성' : '-' + maintDiffCV.toLocaleString('ko-KR') + ' CV')) + '</div>',
            '        </div>',
            '    </div>',
            '</div>'
        ].join('\n');

        bodyEl.innerHTML = promoRequirementsCardHtml + mainContentHtml + maintHtml;
    };

    // 8. renderTree가 카드를 그리기 직전에 미리 캐시된 직급 및 본인/산하 실적 계산 결과를 노드에 주입
    const origRenderTree = window.renderTree;
    if (typeof origRenderTree === 'function' && !origRenderTree._preRankSyncWrappedV35) {
        const wrappedRenderTree = function() {
            window.applyCachedRanksToTreeMemory();
            const allSales = window.allSalesData ? window.allSalesData : (window.integrated_sales_history ? window.integrated_sales_history : []);
            if (Array.isArray(allSales) && allSales.length > 0 && typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
                window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData);
            }
            const r = origRenderTree.apply(this, arguments);
            if (Array.isArray(allSales) && allSales.length > 0 && typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
                window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData);
            }
            return r;
        };
        wrappedRenderTree._preRankSyncWrappedV35 = true;
        window.renderTree = wrappedRenderTree;
    }

    // 9. 카드 클릭 시 내비게이터 창이 열려 있다면 선택된 회원으로 즉시 자동 갱신
    const origExecClick = window.executeNodeSingleClick;
    if (typeof origExecClick === 'function' && !origExecClick._navSyncWrappedV35) {
        const wrappedClick = async function(id) {
            const r = await origExecClick.apply(this, arguments);
            if (window.bizNavPopupWindow && !window.bizNavPopupWindow.closed) {
                window.renderBusinessNavigator(id, window.bizNavPopupWindow.document);
            }
            return r;
        };
        wrappedClick._navSyncWrappedV35 = true;
        window.executeNodeSingleClick = wrappedClick;
    }

    window.applyCachedRanksToTreeMemory();
    setTimeout(function() {
        const allSales = window.allSalesData ? window.allSalesData : (window.integrated_sales_history ? window.integrated_sales_history : []);
        if (typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
            window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData);
        }
        if (typeof window.calculateLocalPerformance === 'function') {
            window.calculateLocalPerformance(window.currentSelectedId);
        }
        if (typeof window.renderTreeCardStatusBadges === 'function') {
            window.renderTreeCardStatusBadges();
        }
    }, 120);
})();
// ============================================================================
// [36] 📐 내비게이터 & 매출기간검색 인페이지(In-Page) 모달 전환 + 콘텐츠 딱 맞춤(Auto-fit) + 크기/위치 영구 유지
//      - 외부 브라우저 팝업(about:blank) 대신 화면 내부 모달창으로 통합 렌더링
//      - 내부 콘텐츠 높이에 딱 맞게 자동 조절되며, 사용자가 조절한 창 크기와 위치를 localStorage에 영구 보존
//      - 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호 완전 배제
// ============================================================================
(function initAutoFitResizableInPageModalsV36() {
    const STORAGE_PREFIX = 'BS_MODAL_SIZE_POS_V36_';
    let topZIndex = 2147483600;

    function injectModalStylesV36() {
        if (document.getElementById('bs-autofit-modal-css-v36')) return;
        const st = document.createElement('style');
        st.id = 'bs-autofit-modal-css-v36';
        st.textContent = [
            '.bs-modal-wrap-v36 {',
            '    position: fixed !important;',
            '    background: #111827 !important;',
            '    border: 1.5px solid #475569 !important;',
            '    border-radius: 10px !important;',
            '    box-shadow: 0 25px 60px rgba(0, 0, 0, 0.88), 0 0 0 1px rgba(255,255,255,0.06) !important;',
            '    display: flex !important;',
            '    flex-direction: column !important;',
            '    overflow: hidden !important;',
            '    min-width: 420px !important;',
            '    min-height: 220px !important;',
            '    max-width: 98vw !important;',
            '    max-height: 95vh !important;',
            '    box-sizing: border-box !important;',
            '}',
            '.bs-modal-header-v36 {',
            '    height: 38px !important;',
            '    min-height: 38px !important;',
            '    background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%) !important;',
            '    border-bottom: 1px solid #334155 !important;',
            '    display: flex !important;',
            '    align-items: center !important;',
            '    justify-content: space-between !important;',
            '    padding: 0 12px !important;',
            '    cursor: move !important;',
            '    user-select: none !important;',
            '    flex-shrink: 0 !important;',
            '}',
            '.bs-modal-title-box-v36 {',
            '    display: flex !important;',
            '    align-items: center !important;',
            '    gap: 8px !important;',
            '    color: #f8fafc !important;',
            '    font-size: 13px !important;',
            '    font-weight: 800 !important;',
            '    overflow: hidden !important;',
            '    white-space: nowrap !important;',
            '    text-overflow: ellipsis !important;',
            '}',
            '.bs-modal-ctrl-box-v36 {',
            '    display: flex !important;',
            '    align-items: center !important;',
            '    gap: 6px !important;',
            '    flex-shrink: 0 !important;',
            '}',
            '.bs-modal-size-badge-v36 {',
            '    font-size: 10.5px !important;',
            '    color: #94a3b8 !important;',
            '    background: #0f172a !important;',
            '    border: 1px solid #334155 !important;',
            '    padding: 2px 6px !important;',
            '    border-radius: 4px !important;',
            '    font-family: monospace !important;',
            '}',
            '.bs-modal-btn-v36 {',
            '    background: #1e293b !important;',
            '    border: 1px solid #475569 !important;',
            '    color: #e2e8f0 !important;',
            '    border-radius: 5px !important;',
            '    padding: 3px 8px !important;',
            '    font-size: 11px !important;',
            '    font-weight: 700 !important;',
            '    cursor: pointer !important;',
            '    line-height: 1.2 !important;',
            '}',
            '.bs-modal-btn-v36:hover {',
            '    background: #334155 !important;',
            '    color: #ffffff !important;',
            '}',
            '.bs-modal-btn-close-v36 {',
            '    background: rgba(239, 68, 68, 0.2) !important;',
            '    border: 1px solid rgba(239, 68, 68, 0.5) !important;',
            '    color: #fca5a5 !important;',
            '}',
            '.bs-modal-btn-close-v36:hover {',
            '    background: #ef4444 !important;',
            '    color: #ffffff !important;',
            '}',
            '.bs-modal-iframe-v36 {',
            '    flex: 1 !important;',
            '    width: 100% !important;',
            '    height: 100% !important;',
            '    border: none !important;',
            '    background: #111827 !important;',
            '    display: block !important;',
            '}',
            '.bs-modal-resize-e-v36 { position: absolute !important; top: 38px; right: 0; width: 7px; bottom: 14px; cursor: ew-resize !important; z-index: 20 !important; }',
            '.bs-modal-resize-s-v36 { position: absolute !important; left: 0; right: 14px; bottom: 0; height: 7px; cursor: ns-resize !important; z-index: 20 !important; }',
            '.bs-modal-resize-se-v36 {',
            '    position: absolute !important;',
            '    right: 0; bottom: 0;',
            '    width: 16px; height: 16px;',
            '    cursor: nwse-resize !important;',
            '    z-index: 25 !important;',
            '    background: linear-gradient(135deg, transparent 50%, #60a5fa 50%) !important;',
            '    border-bottom-right-radius: 8px !important;',
            '}'
        ].join('\n');
        document.head.appendChild(st);
    }

    function getDefaultModalConfig(typeKey) {
        if (typeKey === 'BIZNAVIGATORPOPUP') {
            return { width: 690, height: 615, title: '🧭 비지네스 내비게이터 (승급 & 품위유지 가이드)' };
        }
        if (typeKey === 'SALESSEARCHPOPUP') {
            return { width: 850, height: 540, title: '🔍 매출 기간 검색' };
        }
        if (typeKey === 'COMP_PLAN_HELP') {
            return { width: 1060, height: 680, title: '📋 Compensation Plan (보상플랜 요약표)' };
        }
        return { width: 720, height: 580, title: '비지네스 모달' };
    }

    function loadSavedModalState(typeKey) {
        try {
            const raw = localStorage.getItem(STORAGE_PREFIX + typeKey);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.width >= 400 && parsed.height >= 200) {
                return parsed;
            }
        } catch (e) {}
        return null;
    }

    function saveModalState(typeKey, wrapEl, isUserResized) {
        if (!wrapEl) return;
        const rect = wrapEl.getBoundingClientRect();
        if (rect.width < 400) return;
        if (rect.height < 200) return;

        const prev = loadSavedModalState(typeKey);
        const stateObj = {
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            userResized: Boolean(isUserResized ? true : (prev && prev.userResized))
        };
        try {
            localStorage.setItem(STORAGE_PREFIX + typeKey, JSON.stringify(stateObj));
        } catch (e) {}

        if (typeKey === 'BIZNAVIGATORPOPUP') {
            localStorage.setItem('bs_biz_nav_popup_w', String(stateObj.width));
            localStorage.setItem('bs_biz_nav_popup_h', String(stateObj.height));
        } else if (typeKey === 'SALESSEARCHPOPUP') {
            localStorage.setItem('bs_sales_search_popup_w', String(stateObj.width));
            localStorage.setItem('bs_sales_search_popup_h', String(stateObj.height));
        }
    }

    // 🌟 핵심: 모달 내부 콘텐츠(표/카드) 높이와 너비를 정밀 측정하여 여백 없이 딱 맞게 조절하는 함수
    function fitModalToInnerContent(wrapEl, iframeEl, typeKey, forceFit) {
        if (!wrapEl) return;
        if (!iframeEl) return;

        const saved = loadSavedModalState(typeKey);
        // 사용자가 직접 크기를 조절해 저장한 적이 있고 강제 맞춤(forceFit)이 아니면 사용자의 크기 유지!
        if (!forceFit && saved && saved.userResized) {
            return;
        }

        try {
            const iDoc = iframeEl.contentDocument ? iframeEl.contentDocument : (iframeEl.contentWindow ? iframeEl.contentWindow.document : null);
            if (!iDoc) return;
            if (!iDoc.body) return;

            // 내부 중복 헤더(.popup-header) 숨김 및 여백 최적화
            let fixStyle = iDoc.getElementById('bs-inner-autofit-style-v36');
            if (!fixStyle) {
                fixStyle = iDoc.createElement('style');
                fixStyle.id = 'bs-inner-autofit-style-v36';
                fixStyle.textContent = [
                    '.popup-header { display: none !important; }',
                    'body { margin: 0 !important; overflow-x: hidden !important; }',
                    '#bizNavBody { padding: 12px 14px !important; }',
                    '.table-wrap { max-height: calc(100vh - 96px) !important; }'
                ].join('\n');
                if (iDoc.head) iDoc.head.appendChild(fixStyle);
            }

            // 모달 상단 타이틀 텍스트에 대상 회원명 배지(#bizNavTargetBadge) 동기화
            const targetBadge = iDoc.getElementById('bizNavTargetBadge');
            const titleSpan = wrapEl.querySelector('.bs-modal-title-text-v36');
            if (titleSpan && typeKey === 'BIZNAVIGATORPOPUP') {
                const badgeTxt = targetBadge && targetBadge.innerText ? ' ' + targetBadge.innerText : '';
                titleSpan.textContent = '🧭 비지네스 내비게이터 ' + badgeTxt;
            }

            const vw = window.innerWidth ? window.innerWidth : 1400;
            const vh = window.innerHeight ? window.innerHeight : 900;
            const headerBarH = 38;

            let idealW = wrapEl.getBoundingClientRect().width;
            let idealH = wrapEl.getBoundingClientRect().height;

            if (typeKey === 'BIZNAVIGATORPOPUP') {
                const navBody = iDoc.getElementById('bizNavBody');
                if (navBody && navBody.children.length > 0) {
                    const contentH = navBody.scrollHeight;
                    idealW = forceFit ? 690 : Math.max(660, Math.min(760, idealW));
                    idealH = Math.min(vh - 36, Math.max(320, contentH + headerBarH + 6));
                }
            } else if (typeKey === 'SALESSEARCHPOPUP') {
                const filterBar = iDoc.querySelector('.filter-bar');
                const summaryBar = iDoc.querySelector('.summary-bar');
                const tableEl = iDoc.querySelector('table');

                const fH = filterBar ? filterBar.offsetHeight : 46;
                const sH = summaryBar ? summaryBar.offsetHeight : 34;
                const tH = tableEl ? tableEl.offsetHeight : 220;

                const rawNeededH = fH + sH + tH + headerBarH + 10;
                idealW = forceFit ? 850 : Math.max(720, Math.min(980, idealW));
                // 행이 적을 때는 표 길이에 딱 맞추고, 행이 많을 때는 최대 640px(또는 화면 82%)에서 깔끔하게 스크롤
                idealH = Math.min(Math.round(vh * 0.82), Math.max(300, Math.min(640, rawNeededH)));
            } else if (typeKey === 'COMP_PLAN_HELP') {
                const cpTable = iDoc.querySelector('table.cp-table, table');
                const cpHeader = iDoc.querySelector('.cp-header');
                if (cpTable) {
                    const neededW = cpTable.scrollWidth + 60;
                    const neededH = (cpHeader ? cpHeader.offsetHeight : 60) + cpTable.offsetHeight + headerBarH + 65;
                    idealW = Math.min(vw - 40, Math.max(820, neededW));
                    idealH = Math.min(vh - 40, Math.max(480, neededH));
                }
            }

            wrapEl.style.width = Math.round(idealW) + 'px';
            wrapEl.style.height = Math.round(idealH) + 'px';

            // 화면 밖으로 삐져나가지 않도록 위치 보정
            const rect = wrapEl.getBoundingClientRect();
            if (rect.right > vw - 10) {
                wrapEl.style.left = Math.max(10, vw - Math.round(idealW) - 16) + 'px';
            }
            if (rect.bottom > vh - 10) {
                wrapEl.style.top = Math.max(10, vh - Math.round(idealH) - 16) + 'px';
            }

            const sizeBadge = wrapEl.querySelector('.bs-modal-size-badge-v36');
            if (sizeBadge) {
                sizeBadge.textContent = Math.round(idealW) + ' × ' + Math.round(idealH);
            }
        } catch (e) {}
    }

    if (!window._bsNativeOpenV36) {
        window._bsNativeOpenV36 = window.open.bind(window);
    }

    // 모든 내비게이터 / 매출기간검색 / 보상플랜 팝업 요청을 인페이지 모달창으로 변환
    window.open = function(url, name, specs) {
        const strUrl = String(url ? url : '').trim();
        if (strUrl && strUrl !== 'about:blank' && /^https?:\/\//i.test(strUrl) && !strUrl.includes(window.location.host)) {
            return window._bsNativeOpenV36(url, name, specs);
        }

        injectModalStylesV36();

        const typeKey = String(name ? name : 'MODAL').trim().toUpperCase();
        const modalId = 'bs-inpage-modal-' + typeKey;
        const oldModal = document.getElementById(modalId);
        if (oldModal) oldModal.remove();

        const defCfg = getDefaultModalConfig(typeKey);
        const saved = loadSavedModalState(typeKey);

        const vw = window.innerWidth ? window.innerWidth : 1400;
        const vh = window.innerHeight ? window.innerHeight : 900;

        let initW = saved ? Math.min(saved.width, vw - 24) : Math.min(defCfg.width, vw - 30);
        let initH = saved ? Math.min(saved.height, vh - 24) : Math.min(defCfg.height, vh - 30);
        let initLeft = saved && typeof saved.left === 'number'
            ? Math.min(Math.max(10, saved.left), Math.max(10, vw - initW - 10))
            : Math.max(20, Math.round((vw - initW) / 2));
        let initTop = saved && typeof saved.top === 'number'
            ? Math.min(Math.max(48, saved.top), Math.max(48, vh - initH - 10))
            : Math.max(54, Math.round((vh - initH) / 2));

        const wrap = document.createElement('div');
        wrap.id = modalId;
        wrap.className = 'bs-modal-wrap-v36 bs-inpage-modal-wrap-v29';
        wrap.style.width = initW + 'px';
        wrap.style.height = initH + 'px';
        wrap.style.left = initLeft + 'px';
        wrap.style.top = initTop + 'px';
        wrap.style.zIndex = String(++topZIndex);

        wrap.innerHTML = [
            '<div class="bs-modal-header-v36">',
            '    <div class="bs-modal-title-box-v36">',
            '        <span class="bs-modal-title-text-v36">' + defCfg.title + '</span>',
            '    </div>',
            '    <div class="bs-modal-ctrl-box-v36">',
            '        <span class="bs-modal-size-badge-v36" title="현재 모달창 크기 (가로 × 세로)">' + initW + ' × ' + initH + '</span>',
            '        <button type="button" class="bs-modal-btn-v36 bs-btn-autofit-v36" title="내부 콘텐츠 크기에 딱 맞게 창 크기를 자동 조절합니다">내용 맞춤</button>',
            '        <button type="button" class="bs-modal-btn-v36 bs-modal-btn-close-v36" title="모달 닫기 (ESC)">닫기 ✕</button>',
            '    </div>',
            '</div>',
            '<iframe class="bs-modal-iframe-v36" src="about:blank"></iframe>',
            '<div class="bs-modal-resize-e-v36" title="가로 크기 조절"></div>',
            '<div class="bs-modal-resize-s-v36" title="세로 크기 조절"></div>',
            '<div class="bs-modal-resize-se-v36" title="드래그하여 창 크기 조절 (자동 저장)"></div>'
        ].join('');

        document.body.appendChild(wrap);

        wrap.addEventListener('mousedown', function() {
            wrap.style.zIndex = String(++topZIndex);
        });

        const headerEl = wrap.querySelector('.bs-modal-header-v36');
        const titleTextEl = wrap.querySelector('.bs-modal-title-text-v36');
        const sizeBadgeEl = wrap.querySelector('.bs-modal-size-badge-v36');
        const btnAutoFit = wrap.querySelector('.bs-btn-autofit-v36');
        const btnClose = wrap.querySelector('.bs-modal-btn-close-v36');
        const iframeEl = wrap.querySelector('.bs-modal-iframe-v36');

        let isClosed = false;
        const closeModal = function() {
            if (isClosed) return;
            saveModalState(typeKey, wrap, false);
            isClosed = true;
            wrap.remove();
            if (typeKey === 'BIZNAVIGATORPOPUP') window.bizNavPopupWindow = null;
            if (typeKey === 'SALESSEARCHPOPUP') window.salesSearchPopupWindow = null;
        };

        btnClose.onclick = function(e) {
            e.stopPropagation();
            closeModal();
        };

        // [내용 맞춤] 버튼 클릭 시: 수동 크기 잠금을 해제하고 콘텐츠에 딱 맞게 즉시 리사이즈 후 저장!
        btnAutoFit.onclick = function(e) {
            e.stopPropagation();
            try { localStorage.removeItem(STORAGE_PREFIX + typeKey); } catch (err) {}
            fitModalToInnerContent(wrap, iframeEl, typeKey, true);
            saveModalState(typeKey, wrap, false);
        };

        // 상단 헤더 더블클릭 시에도 내용 맞춤 실행
        headerEl.addEventListener('dblclick', function() {
            btnAutoFit.click();
        });

        // 1. 상단 바 드래그 이동 (위치 자동 저장)
        headerEl.addEventListener('mousedown', function(e) {
            if (e.target.closest('button')) return;
            e.preventDefault();
            wrap.style.zIndex = String(++topZIndex);
            iframeEl.style.pointerEvents = 'none';

            const startX = e.clientX;
            const startY = e.clientY;
            const rect = wrap.getBoundingClientRect();

            const onMove = function(ev) {
                const nx = Math.max(0, Math.min(window.innerWidth - 80, rect.left + ev.clientX - startX));
                const ny = Math.max(0, Math.min(window.innerHeight - 40, rect.top + ev.clientY - startY));
                wrap.style.left = Math.round(nx) + 'px';
                wrap.style.top = Math.round(ny) + 'px';
            };
            const onUp = function() {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                iframeEl.style.pointerEvents = 'auto';
                saveModalState(typeKey, wrap, false);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });

        // 2. 우측 / 하단 / 우하단 모서리 드래그 크기 조절 (조절한 크기 영구 유지!)
        function bindResizeHandle(handleSelector, allowW, allowH) {
            const handleEl = wrap.querySelector(handleSelector);
            if (!handleEl) return;

            handleEl.addEventListener('mousedown', function(e) {
                e.preventDefault();
                e.stopPropagation();
                wrap.style.zIndex = String(++topZIndex);
                iframeEl.style.pointerEvents = 'none';

                const startX = e.clientX;
                const startY = e.clientY;
                const rect = wrap.getBoundingClientRect();

                const onMove = function(ev) {
                    const nw = allowW ? Math.max(420, Math.min(window.innerWidth - rect.left - 8, rect.width + ev.clientX - startX)) : rect.width;
                    const nh = allowH ? Math.max(220, Math.min(window.innerHeight - rect.top - 8, rect.height + ev.clientY - startY)) : rect.height;
                    if (allowW) wrap.style.width = Math.round(nw) + 'px';
                    if (allowH) wrap.style.height = Math.round(nh) + 'px';
                    sizeBadgeEl.textContent = Math.round(nw) + ' × ' + Math.round(nh);
                };
                const onUp = function() {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    iframeEl.style.pointerEvents = 'auto';
                    // 사용자가 직접 조절했으므로 userResized = true 로 영구 저장!
                    saveModalState(typeKey, wrap, true);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
            });
        }

        bindResizeHandle('.bs-modal-resize-e-v36', true, false);
        bindResizeHandle('.bs-modal-resize-s-v36', false, true);
        bindResizeHandle('.bs-modal-resize-se-v36', true, true);

        const win = iframeEl.contentWindow;
        if (win) {
            win.close = closeModal;
            win.focus = function() {
                wrap.style.zIndex = String(++topZIndex);
            };
            try {
                Object.defineProperty(win, 'closed', {
                    get: function() { return isClosed; },
                    configurable: true
                });
            } catch (e) {}

            // 내부 문서가 렌더링되거나 회원이 바뀔 때마다 자동 맞춤 점검 (수동 리사이즈 안 했을 시 콘텐츠에 딱 맞춤)
            const triggerAutoFitChecks = function() {
                [60, 180, 380].forEach(function(delay) {
                    setTimeout(function() {
                        if (isClosed) return;
                        if (win.document && win.document.title && typeKey !== 'BIZNAVIGATORPOPUP') {
                            titleTextEl.textContent = win.document.title;
                        }
                        fitModalToInnerContent(wrap, iframeEl, typeKey, false);
                    }, delay);
                });
            };

            triggerAutoFitChecks();
    // 🌟 [깜빡임 원천 차단] 계보도(renderTree)가 화면에 카드를 그리기 직전에
    // 미리 4기수 제한 직급 계산을 먼저 수행하여 처음부터 DIRECTOR로 렌더링되도록 처리!
    const origRenderTree = window.renderTree;
    if (typeof origRenderTree === 'function' && !origRenderTree._preRankSyncWrappedV35) {
        const wrappedRenderTree = function() {
            const allSales = window.allSalesData ? window.allSalesData : (window.integrated_sales_history ? window.integrated_sales_history : []);
            if (Array.isArray(allSales) && allSales.length > 0 && typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
                window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(allSales, window.flatMembersData);
            }
            return origRenderTree.apply(this, arguments);
        };
        wrappedRenderTree._preRankSyncWrappedV35 = true;
        window.renderTree = wrappedRenderTree;
    }
            setTimeout(function() {
                try {
                    if (!isClosed && win.document && win.document.body && typeof MutationObserver !== 'undefined') {
                        const obs = new MutationObserver(function() {
                            fitModalToInnerContent(wrap, iframeEl, typeKey, false);
                        });
                        obs.observe(win.document.body, { childList: true, subtree: true });
                    }
                } catch (e) {}
            }, 150);
        }

        return win;
    };
})();
// ============================================================================
// [37] 📝 매출 기간 검색 모달창 내부 매출/구독 등록(Create) · 편집(Update) · 삭제(Delete) 및 TiDB 실시간 연동
//      - 조회 전용이던 매출 기간 검색창을 인라인 CRUD 에디터로 업그레이드
//      - 등록/수정/삭제 즉시 백엔드(/api/sales) 저장 및 계보도·실적집계·내비게이터 실시간 반영
//      - 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호 완전 배제
// ============================================================================
(function initSalesSearchModalFullCRUDV37() {
    function normId(val) {
        if (!val) return '';
        let s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        return String(s).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function parseNum(val) {
        if (typeof val === 'number') return isNaN(val) ? 0 : val;
        const cleaned = String(val ? val : '').replace(/[^0-9.-]/g, '');
        const num = Number(cleaned);
        return isNaN(num) ? 0 : num;
    }

    function formatComma(val) {
        return parseNum(val).toLocaleString('ko-KR');
    }

    function cleanDate(val) {
        if (!val) return '';
        const s = String(val).trim().replace(/\//g, '-');
        if (/^\d{4}$/.test(s)) {
            const mm = s.substring(0, 2);
            const dd = s.substring(2, 4);
            return '2026-' + mm + '-' + dd;
        }
        return s.substring(0, 10);
    }

    function getMasterSalesArray() {
        if (!Array.isArray(window.allSalesData)) {
            window.allSalesData = Array.isArray(window.integrated_sales_history) ? window.integrated_sales_history : [];
        }
        window.integrated_sales_history = window.allSalesData;
        return window.allSalesData;
    }

    // 모든 매출 레코드에 고유 추적 ID(_crudUid) 부여
    function ensureSalesCrudUids() {
        const list = getMasterSalesArray();
        list.forEach(function(s, idx) {
            if (!s) return;
            if (!s._crudUid) {
                s._crudUid = 'sale_uid_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).substring(2, 7);
            }
        });
        return list;
    }

    // 회원번호 또는 이름으로 정확한 회원 노드 찾기
    window.resolveMemberForSalesCrud = function(rawInput) {
        const q = String(rawInput ? rawInput : '').trim();
        if (!q) return null;
        if (typeof window.findMemberNode === 'function') {
            const direct = window.findMemberNode(q);
            if (direct) return direct;
        }
        const pool = typeof window.getUniqueMembers === 'function' ? window.getUniqueMembers() : [];
        const qLower = q.toLowerCase();
        const qNorm = normId(q);

        for (let i = 0; i < pool.length; i++) {
            const m = pool[i];
            const mId = String(m.id ? m.id : (m.member_id ? m.member_id : '')).trim();
            const mName = String(m.name ? m.name : '').trim();
            if (mId.toLowerCase() === qLower) return m;
            if (normId(mId) === qNorm && qNorm !== '') return m;
            if (mName.toLowerCase() === qLower) return m;
        }
        return null;
    };

    // 특정 회원의 전체 매출 내역을 TiDB 백엔드(/api/sales)에 동기화하고 메인 화면 전체 갱신
    window.syncMemberSalesToBackendV37 = async function(memberId) {
        const mNode = window.resolveMemberForSalesCrud(memberId);
        const canonicalId = mNode && mNode.id ? mNode.id : String(memberId ? memberId : '').trim().toUpperCase();
        if (!canonicalId) return false;

        const targetNorm = normId(canonicalId);
        const masterList = ensureSalesCrudUids();

        const memberRecords = [];
        masterList.forEach(function(s) {
            if (!s) return;
            const sNorm = normId(s.member_id ? s.member_id : (s.memberId ? s.memberId : s.id));
            if (sNorm === targetNorm) {
                const dStr = cleanDate(s.transaction_date ? s.transaction_date : (s.sales_date ? s.sales_date : s.date));
                const sType = String(s.type ? s.type : (s.sale_type ? s.sale_type : (s.category ? s.category : '매출'))).trim();
                const cvVal = parseNum(s.cv !== undefined ? s.cv : s.sales_cv);
                const pvVal = parseNum(s.pv !== undefined ? s.pv : s.sales_pv);
                if (dStr) {
                    memberRecords.push({
                        member_id: canonicalId,
                        type: sType === '구독' ? '구독' : '매출',
                        sale_type: sType === '구독' ? '구독' : '매출',
                        category: sType === '구독' ? '구독' : '매출',
                        date: dStr,
                        sales_date: dStr,
                        transaction_date: dStr,
                        cv: cvVal,
                        sales_cv: cvVal,
                        pv: pvVal,
                        sales_pv: pvVal
                    });
                }
            }
        });

        try {
            const apiBase = window.API_BASE ? window.API_BASE : 'http://127.0.0.1:3005';
            await window.fetch(apiBase + '/api/sales', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberId: canonicalId,
                    member_id: canonicalId,
                    sales: memberRecords,
                    records: memberRecords
                })
            });
        } catch (e) {}

        // 메인 화면의 좌측 매출 패널, 하단 실적 집계, 계보도 카드 직급/배지, 내비게이터 즉시 갱신
        if (typeof window.computeAllMembersTeamBonusByPeriod === 'function') {
            window.lastAllMembersTeamBonusMap = window.computeAllMembersTeamBonusByPeriod(masterList, window.flatMembersData);
        }
        if (window.currentSelectedId && normId(window.currentSelectedId) === targetNorm) {
            if (typeof window.loadMemberSales === 'function') window.loadMemberSales(window.currentSelectedId);
        }
        if (typeof window.calculateLocalPerformance === 'function') {
            window.calculateLocalPerformance(window.currentSelectedId);
        }
        if (typeof window.renderTreeCardStatusBadges === 'function') {
            window.renderTreeCardStatusBadges();
        }
        if (window.bizNavPopupWindow && !window.bizNavPopupWindow.closed && typeof window.renderBusinessNavigator === 'function') {
            window.renderBusinessNavigator(window.currentSelectedId, window.bizNavPopupWindow.document);
        }
        return true;
    };

    // 매출 기간 검색 모달창 HTML 템플릿 (인라인 등록/편집/삭제 UI 탑재)
    function buildSalesSearchCrudPopupHtml(initStart, initEnd) {
        return [
            '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>🔍 매출 기간 검색 (매출 등록/편집/삭제)</title>',
            '<style>',
            '  * { box-sizing: border-box; font-family: "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif; }',
            '  body { margin: 0; padding: 12px 14px; background: #111827; color: #f3f4f6; font-size: 12px; overflow-x: hidden; }',
            '  .filter-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; background: #1f2937; border: 1px solid #374151; padding: 8px 12px; border-radius: 8px; margin-bottom: 8px; }',
            '  .filter-left { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }',
            '  .filter-right { display: flex; align-items: center; gap: 6px; }',
            '  input[type="date"], input[type="text"], select { background: #111827; border: 1px solid #4b5563; color: #f9fafb; border-radius: 5px; padding: 4px 7px; font-size: 11.5px; outline: none; }',
            '  input[type="date"]:focus, input[type="text"]:focus, select:focus { border-color: #60a5fa; }',
            '  .btn { border-radius: 5px; padding: 5px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; border: 1px solid transparent; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; }',
            '  .btn-search { background: #2563eb; border-color: #3b82f6; color: #ffffff; }',
            '  .btn-search:hover { background: #1d4ed8; }',
            '  .btn-all { background: #374151; border-color: #4b5563; color: #e5e7eb; }',
            '  .btn-all:hover { background: #4b5563; }',
            '  .btn-add-toggle { background: #059669; border-color: #10b981; color: #ffffff; }',
            '  .btn-add-toggle:hover { background: #047857; }',
            '  .add-form-box { display: none; background: #1e293b; border: 1.5px dashed #3b82f6; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }',
            '  .add-form-box.open { display: flex; }',
            '  .summary-bar { display: flex; justify-content: space-between; align-items: center; background: #1f2937; border: 1px solid #374151; padding: 6px 12px; border-radius: 6px; margin-bottom: 8px; font-size: 11.5px; }',
            '  .table-wrap { border: 1px solid #374151; border-radius: 8px; overflow-y: auto; max-height: calc(100vh - 145px); background: #0f172a; }',
            '  table { width: 100%; border-collapse: collapse; font-size: 11.5px; table-layout: fixed; }',
            '  thead th { position: sticky; top: 0; background: #1e293b; color: #9ca3af; font-weight: 700; padding: 7px 6px; border-bottom: 1px solid #374151; text-align: center; z-index: 5; }',
            '  tbody tr { border-bottom: 1px solid #1f2937; }',
            '  tbody tr:hover { background: rgba(59, 130, 246, 0.08); }',
            '  tbody td { padding: 5px 6px; vertical-align: middle; text-align: center; color: #e5e7eb; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
            '  .row-inp { width: 100%; background: #111827; border: 1px solid #374151; color: #ffffff; border-radius: 4px; padding: 3px 6px; font-size: 11.5px; }',
            '  .row-inp-num { text-align: right; font-weight: 700; font-family: monospace; }',
            '  .row-inp.dirty { border-color: #f59e0b; background: rgba(245, 158, 11, 0.12); }',
            '  .btn-row-save { background: #1e293b; border: 1px solid #475569; color: #94a3b8; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; cursor: pointer; }',
            '  .btn-row-save.active { background: #2563eb; border-color: #60a5fa; color: #ffffff; box-shadow: 0 0 6px rgba(37,99,235,0.5); }',
            '  .btn-row-del { background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); color: #fca5a5; padding: 3px 7px; border-radius: 4px; font-size: 11px; font-weight: 700; cursor: pointer; margin-left: 3px; }',
            '  .btn-row-del:hover { background: #ef4444; color: #ffffff; }',
            '</style></head><body>',
            '  <div class="filter-bar">',
            '    <div class="filter-left">',
            '      <strong style="color:#9ca3af;">조회기간</strong>',
            '      <input type="date" id="sp-start-date" value="' + initStart + '">',
            '      <span style="color:#6b7280;">~</span>',
            '      <input type="date" id="sp-end-date" value="' + initEnd + '">',
            '      <input type="text" id="sp-member-kw" placeholder="회원명 또는 ID 필터..." style="width:135px;">',
            '      <button type="button" class="btn btn-search" id="sp-btn-search">조회</button>',
            '      <button type="button" class="btn btn-all" id="sp-btn-all" title="전체 기간 조회">전체기간</button>',
            '    </div>',
            '    <div class="filter-right">',
            '      <button type="button" class="btn btn-add-toggle" id="sp-btn-toggle-add">+ 신규 매출 등록</button>',
            '    </div>',
            '  </div>',
            '  <div class="add-form-box" id="sp-add-form-box">',
            '    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">',
            '      <strong style="color:#60a5fa; font-size:11.5px;">신규등록 :</strong>',
            '      <input type="text" id="sp-new-member" list="sp-member-datalist" placeholder="회원ID 또는 이름" style="width:140px;" title="계보도에 등록된 회원번호 또는 이름을 입력하세요">',
            '      <datalist id="sp-member-datalist"></datalist>',
            '      <select id="sp-new-type"><option value="매출">매출</option><option value="구독">구독</option></select>',
            '      <input type="text" id="sp-new-date" placeholder="YYYY-MM-DD (또는 MMDD)" style="width:115px;">',
            '      <input type="text" id="sp-new-cv" placeholder="CV 입력" style="width:95px; text-align:right;">',
            '      <input type="text" id="sp-new-pv" placeholder="PV 입력" style="width:95px; text-align:right;">',
            '    </div>',
            '    <div style="display:flex; align-items:center; gap:6px;">',
            '      <button type="button" class="btn btn-search" id="sp-btn-submit-new">등록 저장</button>',
            '      <button type="button" class="btn btn-all" id="sp-btn-cancel-new">닫기</button>',
            '    </div>',
            '  </div>',
            '  <div class="summary-bar">',
            '    <div>조회 건수: <strong id="sp-total-count" style="color:#fbbf24;">0</strong>건 <span id="sp-sync-msg" style="margin-left:10px; color:#10b981; font-weight:bold;"></span></div>',
            '    <div>합계 CV: <strong id="sp-total-cv" style="color:#60a5fa;">0</strong> CV &nbsp;/&nbsp; 합계 PV: <strong id="sp-total-pv" style="color:#10b981;">0</strong> PV</div>',
            '  </div>',
            '  <div class="table-wrap">',
            '    <table>',
            '      <colgroup>',
            '        <col style="width: 105px;">',
            '        <col style="width: 85px;">',
            '        <col style="width: 72px;">',
            '        <col style="width: 112px;">',
            '        <col style="width: 115px;">',
            '        <col style="width: 115px;">',
            '        <col style="width: 108px;">',
            '      </colgroup>',
            '      <thead>',
            '        <tr>',
            '          <th>회원번호</th>',
            '          <th>성명</th>',
            '          <th>구분</th>',
            '          <th>매출일자</th>',
            '          <th style="text-align:right; padding-right:10px;">CV</th>',
            '          <th style="text-align:right; padding-right:10px;">PV</th>',
            '          <th>관리 (편집/삭제)</th>',
            '        </tr>',
            '      </thead>',
            '      <tbody id="sp-crud-tbody"></tbody>',
            '    </table>',
            '  </div>',
            '</body></html>'
        ].join('\n');
    }

    // 모달 내부 이벤트 바인딩 및 테이블 렌더링 엔진
    window.bindAndRenderSalesSearchCrudModal = function(pDoc) {
        if (!pDoc) return;
        const tbody = pDoc.getElementById('sp-crud-tbody');
        if (!tbody) return;

        const startInp = pDoc.getElementById('sp-start-date');
        const endInp = pDoc.getElementById('sp-end-date');
        const kwInp = pDoc.getElementById('sp-member-kw');
        const btnSearch = pDoc.getElementById('sp-btn-search');
        const btnAll = pDoc.getElementById('sp-btn-all');
        const btnToggleAdd = pDoc.getElementById('sp-btn-toggle-add');
        const addFormBox = pDoc.getElementById('sp-add-form-box');
        const btnSubmitNew = pDoc.getElementById('sp-btn-submit-new');
        const btnCancelNew = pDoc.getElementById('sp-btn-cancel-new');
        const syncMsgEl = pDoc.getElementById('sp-sync-msg');

        const newMemberInp = pDoc.getElementById('sp-new-member');
        const newTypeSel = pDoc.getElementById('sp-new-type');
        const newDateInp = pDoc.getElementById('sp-new-date');
        const newCvInp = pDoc.getElementById('sp-new-cv');
        const newPvInp = pDoc.getElementById('sp-new-pv');
        const dataListEl = pDoc.getElementById('sp-member-datalist');

        function showSyncToast(msg, isErr) {
            if (!syncMsgEl) return;
            syncMsgEl.style.color = isErr ? '#f87171' : '#10b981';
            syncMsgEl.textContent = msg;
            setTimeout(function() {
                if (syncMsgEl.textContent === msg) syncMsgEl.textContent = '';
            }, 2800);
        }

        // 자동완성 회원 목록 채우기
        if (dataListEl && typeof window.getUniqueMembers === 'function') {
            const members = window.getUniqueMembers();
            dataListEl.innerHTML = members.map(function(m) {
                const mId = m.id ? m.id : m.member_id;
                const mName = m.name ? m.name : '';
                return '<option value="' + mId + '">' + mName + ' (' + mId + ')</option>';
            }).join('');
        }

        // 숫자 입력칸 콤마 자동 포맷팅 헬퍼
        function attachCommaFormatter(inpEl) {
            if (!inpEl) return;
            inpEl.addEventListener('input', function() {
                const raw = inpEl.value.replace(/[^0-9]/g, '');
                inpEl.value = raw ? Number(raw).toLocaleString('ko-KR') : '';
            });
        }
        attachCommaFormatter(newCvInp);
        attachCommaFormatter(newPvInp);

        if (newDateInp) {
            newDateInp.addEventListener('blur', function() {
                newDateInp.value = cleanDate(newDateInp.value);
            });
        }

        function renderFilteredRows() {
            const masterList = ensureSalesCrudUids();
            const sDate = startInp ? cleanDate(startInp.value) : '';
            const eDate = endInp ? cleanDate(endInp.value) : '';
            const kw = kwInp ? String(kwInp.value ? kwInp.value : '').trim().toLowerCase() : '';

            const filtered = [];
            let sumCV = 0;
            let sumPV = 0;

            masterList.forEach(function(s) {
                if (!s) return;
                const rawId = String(s.member_id ? s.member_id : (s.memberId ? s.memberId : (s.id ? s.id : ''))).trim();
                if (!rawId) return;

                const dStr = cleanDate(s.transaction_date ? s.transaction_date : (s.sales_date ? s.sales_date : s.date));
                if (!dStr) return;

                if (sDate && dStr < sDate) return;
                if (eDate && dStr > eDate) return;

                const mNode = typeof window.findMemberNode === 'function' ? window.findMemberNode(rawId) : null;
                const mName = mNode && mNode.name ? mNode.name : (s.member_name ? s.member_name : (s.name ? s.name : '-'));

                if (kw) {
                    const matchId = rawId.toLowerCase().indexOf(kw) !== -1;
                    const matchName = String(mName).toLowerCase().indexOf(kw) !== -1;
                    if (!matchId && !matchName) return;
                }

                const cvVal = parseNum(s.cv !== undefined ? s.cv : s.sales_cv);
                const pvVal = parseNum(s.pv !== undefined ? s.pv : s.sales_pv);
                const sType = String(s.type ? s.type : (s.sale_type ? s.sale_type : (s.category ? s.category : '매출'))).trim();

                sumCV += cvVal;
                sumPV += pvVal;

                filtered.push({
                    uid: s._crudUid,
                    memberId: mNode && mNode.id ? mNode.id : rawId,
                    memberName: mName,
                    type: sType === '구독' ? '구독' : '매출',
                    date: dStr,
                    cv: cvVal,
                    pv: pvVal
                });
            });

            filtered.sort(function(a, b) {
                if (a.date !== b.date) return b.date.localeCompare(a.date);
                return String(a.memberId).localeCompare(String(b.memberId));
            });

            const countEl = pDoc.getElementById('sp-total-count');
            const totalCvEl = pDoc.getElementById('sp-total-cv');
            const totalPvEl = pDoc.getElementById('sp-total-pv');
            if (countEl) countEl.textContent = String(filtered.length);
            if (totalCvEl) totalCvEl.textContent = formatComma(sumCV);
            if (totalPvEl) totalPvEl.textContent = formatComma(sumPV);

            if (filtered.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" style="padding: 28px 10px; text-align: center; color: #6b7280;">해당 조건의 매출/구독 내역이 없습니다. 상단 [+ 신규 매출 등록] 버튼으로 추가할 수 있습니다.</td></tr>';
                return;
            }

            tbody.innerHTML = filtered.map(function(row) {
                const isSub = row.type === '구독';
                return [
                    '<tr data-uid="' + row.uid + '" data-member-id="' + row.memberId + '">',
                    '  <td style="font-family:monospace; font-weight:700; color:#60a5fa; cursor:pointer;" class="sp-cell-member" title="클릭 시 계보도에서 해당 회원 선택">' + row.memberId + '</td>',
                    '  <td style="font-weight:700; color:#ffffff; cursor:pointer;" class="sp-cell-member">' + row.memberName + '</td>',
                    '  <td>',
                    '    <select class="row-inp sp-edit-type" style="text-align:center; font-weight:700; color:' + (isSub ? '#fbbf24' : '#60a5fa') + ';">',
                    '      <option value="매출"' + (!isSub ? ' selected' : '') + '>매출</option>',
                    '      <option value="구독"' + (isSub ? ' selected' : '') + '>구독</option>',
                    '    </select>',
                    '  </td>',
                    '  <td><input type="text" class="row-inp sp-edit-date" value="' + row.date + '" style="text-align:center; font-family:monospace;"></td>',
                    '  <td><input type="text" class="row-inp row-inp-num sp-edit-cv" value="' + formatComma(row.cv) + '" style="color:#93c5fd;"></td>',
                    '  <td><input type="text" class="row-inp row-inp-num sp-edit-pv" value="' + formatComma(row.pv) + '" style="color:#6ee7b7;"></td>',
                    '  <td>',
                    '    <button type="button" class="btn-row-save" title="수정 내용 저장 (Enter)">저장</button>',
                    '    <button type="button" class="btn-row-del" title="이 매출 내역 삭제">삭제</button>',
                    '  </td>',
                    '</tr>'
                ].join('');
            }).join('');

            // 각 행의 인라인 편집 / 저장 / 삭제 이벤트 연결
            Array.from(tbody.querySelectorAll('tr[data-uid]')).forEach(function(tr) {
                const uid = tr.getAttribute('data-uid');
                const mId = tr.getAttribute('data-member-id');
                const typeSel = tr.querySelector('.sp-edit-type');
                const dateInp = tr.querySelector('.sp-edit-date');
                const cvInp = tr.querySelector('.sp-edit-cv');
                const pvInp = tr.querySelector('.sp-edit-pv');
                const saveBtn = tr.querySelector('.btn-row-save');
                const delBtn = tr.querySelector('.btn-row-del');

                // 회원번호/성명 클릭 시 메인 계보도에서 해당 회원 카드 선택 연동
                tr.querySelectorAll('.sp-cell-member').forEach(function(cell) {
                    cell.onclick = function() {
                        if (typeof window.executeNodeSingleClick === 'function') {
                            window.executeNodeSingleClick(mId);
                        }
                    };
                });

                function markDirty(el) {
                    if (el) el.classList.add('dirty');
                    if (saveBtn) saveBtn.classList.add('active');
                }

                if (typeSel) {
                    typeSel.addEventListener('change', function() {
                        typeSel.style.color = typeSel.value === '구독' ? '#fbbf24' : '#60a5fa';
                        markDirty(typeSel);
                    });
                }
                if (dateInp) {
                    dateInp.addEventListener('input', function() { markDirty(dateInp); });
                    dateInp.addEventListener('blur', function() { dateInp.value = cleanDate(dateInp.value); });
                }
                if (cvInp) {
                    attachCommaFormatter(cvInp);
                    cvInp.addEventListener('input', function() { markDirty(cvInp); });
                }
                if (pvInp) {
                    attachCommaFormatter(pvInp);
                    pvInp.addEventListener('input', function() { markDirty(pvInp); });
                }

                async function saveRowChanges() {
                    const newType = typeSel ? typeSel.value : '매출';
                    const newDate = cleanDate(dateInp ? dateInp.value : '');
                    const newCv = parseNum(cvInp ? cvInp.value : 0);
                    const newPv = parseNum(pvInp ? pvInp.value : 0);

                    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
                        window.alert('날짜 형식이 올바르지 않습니다. YYYY-MM-DD 또는 MMDD(4자리)로 입력해 주세요.');
                        return;
                    }

                    const master = ensureSalesCrudUids();
                    const targetObj = master.find(function(item) { return item && item._crudUid === uid; });
                    if (!targetObj) return;

                    targetObj.type = newType;
                    targetObj.sale_type = newType;
                    targetObj.category = newType;
                    targetObj.date = newDate;
                    targetObj.sales_date = newDate;
                    targetObj.transaction_date = newDate;
                    targetObj.cv = newCv;
                    targetObj.sales_cv = newCv;
                    targetObj.pv = newPv;
                    targetObj.sales_pv = newPv;

                    if (saveBtn) saveBtn.textContent = '...';
                    await window.syncMemberSalesToBackendV37(mId);
                    showSyncToast('✓ ' + mId + ' 매출 수정 저장 완료', false);
                    renderFilteredRows();
                }

                if (saveBtn) {
                    saveBtn.onclick = function() { saveRowChanges(); };
                }

                [dateInp, cvInp, pvInp].forEach(function(inp) {
                    if (!inp) return;
                    inp.addEventListener('keydown', function(ev) {
                        if (ev.key === 'Enter') {
                            ev.preventDefault();
                            saveRowChanges();
                        }
                    });
                });

                if (delBtn) {
                    delBtn.onclick = async function() {
                        const master = ensureSalesCrudUids();
                        const idx = master.findIndex(function(item) { return item && item._crudUid === uid; });
                        if (idx === -1) return;

                        master.splice(idx, 1);
                        await window.syncMemberSalesToBackendV37(mId);
                        showSyncToast('🗑️ ' + mId + ' 매출 1건 삭제 완료', false);
                        renderFilteredRows();
                    };
                }
            });
        }

        // 상단 버튼 이벤트 연결
        if (!pDoc.body.dataset.crudBoundV37) {
            pDoc.body.dataset.crudBoundV37 = 'true';

            if (btnSearch) btnSearch.onclick = renderFilteredRows;
            if (startInp) startInp.onchange = renderFilteredRows;
            if (endInp) endInp.onchange = renderFilteredRows;
            if (kwInp) {
                kwInp.addEventListener('input', renderFilteredRows);
                kwInp.addEventListener('keydown', function(e) {
                    if (e.key === 'Enter') renderFilteredRows();
                });
            }

            if (btnAll) {
                btnAll.onclick = function() {
                    if (startInp) startInp.value = '';
                    if (endInp) endInp.value = '';
                    if (kwInp) kwInp.value = '';
                    renderFilteredRows();
                };
            }

            if (btnToggleAdd && addFormBox) {
                btnToggleAdd.onclick = function() {
                    const isOpen = addFormBox.classList.toggle('open');
                    if (isOpen) {
                        // 현재 계보도에서 선택된 회원이 있으면 기본값으로 자동 세팅
                        if (newMemberInp && !newMemberInp.value && window.currentSelectedId) {
                            newMemberInp.value = window.currentSelectedId;
                        }
                        if (newDateInp && !newDateInp.value) {
                            const hRange = typeof window.getHeaderPeriodRange === 'function' ? window.getHeaderPeriodRange() : null;
                            newDateInp.value = (hRange && hRange.end) ? hRange.end : '2026-11-16';
                        }
                        if (newMemberInp) newMemberInp.focus();
                    }
                };
            }

            if (btnCancelNew && addFormBox) {
                btnCancelNew.onclick = function() {
                    addFormBox.classList.remove('open');
                };
            }

            if (btnSubmitNew) {
                btnSubmitNew.onclick = async function() {
                    const rawMember = newMemberInp ? newMemberInp.value : '';
                    const mNode = window.resolveMemberForSalesCrud(rawMember);
                    if (!mNode) {
                        window.alert('유효한 회원번호 또는 성명을 입력해 주세요. (입력값: ' + rawMember + ')');
                        if (newMemberInp) newMemberInp.focus();
                        return;
                    }

                    const canonicalId = mNode.id ? mNode.id : mNode.member_id;
                    const sType = newTypeSel ? newTypeSel.value : '매출';
                    const dStr = cleanDate(newDateInp ? newDateInp.value : '');
                    const cvVal = parseNum(newCvInp ? newCvInp.value : 0);
                    const pvVal = parseNum(newPvInp ? newPvInp.value : 0);

                    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
                        window.alert('매출일자를 YYYY-MM-DD 또는 MMDD(4자리) 형식으로 입력해 주세요.');
                        if (newDateInp) newDateInp.focus();
                        return;
                    }
                    if (cvVal <= 0 && pvVal <= 0) {
                        window.alert('CV 또는 PV 금액을 0보다 크게 입력해 주세요.');
                        if (newCvInp) newCvInp.focus();
                        return;
                    }

                    const master = ensureSalesCrudUids();
                    master.unshift({
                        _crudUid: 'sale_uid_' + Date.now() + '_new',
                        member_id: canonicalId,
                        memberId: canonicalId,
                        member_name: mNode.name ? mNode.name : '',
                        type: sType,
                        sale_type: sType,
                        category: sType,
                        date: dStr,
                        sales_date: dStr,
                        transaction_date: dStr,
                        cv: cvVal,
                        sales_cv: cvVal,
                        pv: pvVal,
                        sales_pv: pvVal
                    });

                    // 등록한 날짜가 현재 조회 기간 밖이면 조회 기간을 자동 확장하여 방금 등록한 내역이 바로 보이게 처리
                    if (startInp && startInp.value && dStr < startInp.value) startInp.value = dStr;
                    if (endInp && endInp.value && dStr > endInp.value) endInp.value = dStr;

                    await window.syncMemberSalesToBackendV37(canonicalId);

                    if (newCvInp) newCvInp.value = '';
                    if (newPvInp) newPvInp.value = '';
                    showSyncToast('✓ ' + (mNode.name ? mNode.name : canonicalId) + ' 신규 매출 등록 완료', false);
                    renderFilteredRows();
                };
            }
        }

        renderFilteredRows();
    };

    // 기존 매출 기간 검색 팝업 오픈 함수를 인라인 CRUD 모달 버전으로 오버라이드
    window.openSalesSearchPopupWindow = function() {
        let initStart = '2026-11-16';
        let initEnd = '2026-11-30';
        if (typeof window.getHeaderPeriodRange === 'function') {
            const r = window.getHeaderPeriodRange();
            if (r && r.start) initStart = r.start;
            if (r && r.end) initEnd = r.end;
        }

        const win = window.open('', 'SALESSEARCHPOPUP', 'width=860,height=560,resizable=yes,scrollbars=yes');
        if (!win) return;
        window.salesSearchPopupWindow = win;

        win.document.open();
        win.document.write(buildSalesSearchCrudPopupHtml(initStart, initEnd));
        win.document.close();

        setTimeout(function() {
            window.bindAndRenderSalesSearchCrudModal(win.document);
        }, 40);
    };

    window.toggleSalesSearchPopup = function() {
        if (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed) {
            window.salesSearchPopupWindow.close();
            window.salesSearchPopupWindow = null;
            return;
        }
        window.openSalesSearchPopupWindow();
    };

    window.renderSalesPeriodSearchModal = function(optDoc) {
        const doc = optDoc ? optDoc : (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed ? window.salesSearchPopupWindow.document : null);
        if (doc) {
            window.bindAndRenderSalesSearchCrudModal(doc);
        }
    };
})();
// ============================================================================
// [38] 🔄 상단 헤더 계보도 새로고침(↻) 아이콘을 'VJ 모드 전용 초기화 아이콘'으로 전환
//      1) 기본(VK) 모드에서는 화면에서 완전히 숨김(display: none) 처리
//      2) VJ 모드(window.currentCanvasMode === 'vj')일 때만 아이콘을 표시하여 VJ 캔버스 초기화 실행
//      3) 하단 줌 컨트롤 바(.zoom-controls)에 중복 생성되던 기존 리셋 아이콘은 자동 제거
//      4) 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호 완전 배제
// ============================================================================
(function initHeaderRefreshAsVjOnlyResetButtonV38() {
    // 1. VJ 모드 초기화 실행 함수
    window.handleResetVjCanvas = async function() {
        if (window.currentCanvasMode !== 'vj') return;

        const confirmed = window.confirm('현재 VJ 캔버스의 모든 파트너와 매출 내역을 삭제하고 최초 상태(VJ-001 박성혜 마스터 1명)로 초기화하시겠습니까?');
        if (!confirmed) return;

        try {
            const apiBase = window.API_BASE ? window.API_BASE : 'http://127.0.0.1:3005';
            const res = await window.fetch(apiBase + '/api/vj/reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-canvas-mode': 'vj' },
                body: JSON.stringify({ _canvasMode: 'vj' })
            });
            const data = await res.json();
            if (res.ok && data && data.success) {
                window._vjCachedMembersMap = {};
                window.customTopRootId = null;
                window.currentSelectedId = null;
                localStorage.removeItem('BS_COMPUTED_RANK_CACHE_V35');

                if (typeof window.fetchTreeData === 'function') {
                    await window.fetchTreeData(true);
                } else {
                    window.location.reload();
                }
            } else {
                window.alert('VJ 초기화 중 문제가 발생했습니다.');
            }
        } catch (err) {
            window.alert('VJ 초기화 요청 실패: ' + err.message);
        }
    };

    // 2. 상단 헤더에서 노란색 새로고침(↻) 아이콘 요소 정밀 탐색
    function findHeaderRefreshButton() {
        const headerEl = document.querySelector('header, .header, .top-bar, .top-header-bar');
        if (!headerEl) return null;

        let targetBtn = headerEl.querySelector('#headerRefreshBtn, #resetTreeBtn, #refreshTreeBtn');
        if (targetBtn) return targetBtn;

        const candidates = Array.from(headerEl.querySelectorAll('button, a, .icon-btn, [onclick]'));
        for (let i = 0; i < candidates.length; i++) {
            const el = candidates[i];
            if (el.id === 'bsVjCanvasToggleBtn') continue;
            if (el.id === 'bs-comp-plan-help-btn-v32') continue;
            if (el.id === 'bsLogoutBtn') continue;

            const onclickStr = String(el.getAttribute('onclick') ? el.getAttribute('onclick') : '');
            const titleStr = String(el.getAttribute('title') ? el.getAttribute('title') : '');
            const htmlStr = String(el.innerHTML ? el.innerHTML : '');

            const isSettings = onclickStr.indexOf('toggleSettingsMenu') !== -1 ? true : (titleStr.indexOf('설정') !== -1);
            if (isSettings) continue;

            const isRefreshAction = Boolean(
                onclickStr.indexOf('fetchTreeData') !== -1 ? true :
                onclickStr.indexOf('reset') !== -1 ? true :
                onclickStr.indexOf('reload') !== -1 ? true :
                onclickStr.indexOf('init') !== -1 ? true :
                titleStr.indexOf('새로고침') !== -1 ? true :
                titleStr.indexOf('초기화') !== -1 ? true :
                htmlStr.indexOf('M23 4v6h-6') !== -1 ? true :
                htmlStr.indexOf('M21 12a9 9 0 1 1') !== -1 ? true :
                htmlStr.indexOf('M3 12a9 9 0 1 0') !== -1 ? true :
                htmlStr.indexOf('rotate') !== -1
            );

            if (isRefreshAction) {
                return el;
            }
        }
        return null;
    }

    // 3. 헤더 새로고침 버튼을 기본(VK) 모드에서는 비표시(display: none), VJ 모드에서만 표시
    window.syncHeaderVjResetButtonState = function() {
        const duplicateZoomReset = document.getElementById('bs-vj-floating-reset-btn-v33');
        if (duplicateZoomReset) {
            duplicateZoomReset.remove();
        }

        const refreshBtn = findHeaderRefreshButton();
        if (!refreshBtn) return;

        if (refreshBtn.dataset.vjResetBoundV38 !== 'true') {
            refreshBtn.dataset.vjResetBoundV38 = 'true';
            refreshBtn.removeAttribute('onclick');

            refreshBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') {
                    e.stopImmediatePropagation();
                }

                if (window.currentCanvasMode !== 'vj') {
                    return;
                }
                window.handleResetVjCanvas();
            }, true);
        }

        const isVj = (window.currentCanvasMode === 'vj');
        const nextModeState = isVj ? 'vj_visible' : 'main_hidden';

        if (refreshBtn.dataset.renderedVjState === nextModeState) return;
        refreshBtn.dataset.renderedVjState = nextModeState;

        if (isVj) {
            refreshBtn.disabled = false;
            refreshBtn.title = 'VJ 모드 초기화 (VJ-001 초기 상태로 리셋)';
            refreshBtn.style.setProperty('display', 'inline-flex', 'important');
            refreshBtn.style.setProperty('align-items', 'center', 'important');
            refreshBtn.style.setProperty('justify-content', 'center', 'important');
            refreshBtn.style.setProperty('opacity', '1', 'important');
            refreshBtn.style.setProperty('filter', 'none', 'important');
            refreshBtn.style.setProperty('cursor', 'pointer', 'important');
            refreshBtn.style.setProperty('pointer-events', 'auto', 'important');
            refreshBtn.style.setProperty('color', '#fbbf24', 'important');
        } else {
            // 기본(VK) 모드에서는 아예 보이지 않도록 숨김 처리
            refreshBtn.style.setProperty('display', 'none', 'important');
        }
    };

    // VJ 스위치 클릭 시 즉시 버튼 표시/비표시 전환 연동
    const origToggleVj = window.toggleVjCanvasMode;
    if (typeof origToggleVj === 'function' && !origToggleVj._vjResetSyncWrappedV38) {
        const wrappedToggle = async function(e) {
            const p = origToggleVj.apply(this, arguments);
            window.syncHeaderVjResetButtonState();
            return await p;
        };
        wrappedToggle._vjResetSyncWrappedV38 = true;
        window.toggleVjCanvasMode = wrappedToggle;
    }

    setTimeout(window.syncHeaderVjResetButtonState, 40);
    setTimeout(window.syncHeaderVjResetButtonState, 200);
    setInterval(window.syncHeaderVjResetButtonState, 500);
})();
// ============================================================================
// [39] 📅 VJ 모드 최상위 파트너 가입일 기준 헤더 기수 자동 지정 + 최초/최종매출일 2줄 정밀 동기화
//      1) VJ 모드 진입 또는 최상위 파트너(VJ-001) 가입일 변경 시, 상단 헤더 기간(시작일~종료일)을
//         최상위 파트너의 가입일이 속한 반월 기수(예: 2027-04-01 -> 2027-04-01 ~ 2027-04-15)로 자동 세팅
//      2) VJ-001과 VK-001이 섞이지 않도록 모드별 매출을 엄격히 분리하고 카드 하단 최초/최종매출일 2줄 동기화
//      3) 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호 완전 배제
// ============================================================================
(function initFutureSalesDateSupportAndCardSyncV39() {
    let lastSyncedVjRootJoinDate = '';
    let lastCanvasModeForPeriod = '';

    function modeSafeId(val) {
        if (!val) return '';
        let s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        const raw = String(s).trim().toLowerCase();
        if (raw.indexOf('vj') === 0) {
            return 'vj_' + raw.replace(/^vj-?0*/, '');
        }
        if (raw.indexOf('vk') === 0) {
            return 'vk_' + raw.replace(/^vk-?0*/, '');
        }
        const prefix = (window.currentCanvasMode === 'vj') ? 'vj_' : 'vk_';
        return prefix + raw.replace(/^v[kj]-?0*/, '');
    }

    function cleanDate(val) {
        if (!val) return '';
        const s = String(val).trim().replace(/\//g, '-');
        if (/^\d{4}$/.test(s)) {
            return '2026-' + s.substring(0, 2) + '-' + s.substring(2, 4);
        }
        const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
        return m ? m[1] : '';
    }

    // 특정 날짜(YYYY-MM-DD)가 속한 반월 기수의 시작일(start)과 종료일(end) 반환
    function getHalfMonthPeriodBounds(dateStr) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
        const parts = dateStr.split('-');
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);
        const ymPrefix = parts[0] + '-' + parts[1];

        if (d <= 15) {
            return {
                start: ymPrefix + '-01',
                end: ymPrefix + '-15'
            };
        }
        const lastDay = new Date(y, m, 0).getDate();
        return {
            start: ymPrefix + '-16',
            end: ymPrefix + '-' + String(lastDay).padStart(2, '0')
        };
    }

    // 상단 헤더의 시작일/종료일 input 요소 탐색
    function findHeaderDateInputs() {
        if (typeof window.getHeaderPeriodRange === 'function') {
            const r = window.getHeaderPeriodRange();
            if (r && r.startInput && r.endInput) {
                return { startInput: r.startInput, endInput: r.endInput };
            }
        }
        const headerEl = document.querySelector('header, .header, .top-bar, .top-header-bar');
        const scope = headerEl ? headerEl : document;
        const dateInps = Array.from(scope.querySelectorAll('input[type="date"], input#startDate, input#endDate'));
        if (dateInps.length >= 2) {
            return { startInput: dateInps[0], endInput: dateInps[1] };
        }
        return null;
    }

    // 🌟 VJ 모드 최상위 파트너(VJ-001 등)의 가입일 추출
    function getVjTopRootJoinDate(dateStatsMap) {
        let rootNode = typeof window.getAbsoluteTopRoot === 'function' ? window.getAbsoluteTopRoot() : window.treeData;
        if (!rootNode && typeof window.findMemberNode === 'function') {
            rootNode = window.findMemberNode('VJ-001');
        }

        let joinD = '';
        if (rootNode) {
            const rawJoin = rootNode.joinDate ? rootNode.joinDate : (rootNode.join_date ? rootNode.join_date : (rootNode.reg_date ? rootNode.reg_date : (rootNode.created_at ? rootNode.created_at : '')));
            joinD = cleanDate(rawJoin);
        }

        // 아직 노드에 가입일이 없거나 기본 더미값(2026-11-04)일 경우, 화면에 렌더링된 최상위 카드(VJ-001) 또는 최초매출일에서 확인
        const rootCard = document.getElementById('card_VJ-001') ? document.getElementById('card_VJ-001') : document.querySelector('.node-card');
        if (rootCard) {
            const leafDates = Array.from(rootCard.querySelectorAll('div, span')).map(function(el) {
                return el.children.length === 0 ? cleanDate(el.innerText) : '';
            }).filter(function(d) {
                return /^\d{4}-\d{2}-\d{2}$/.test(d);
            });
            // 카드의 첫 번째 날짜 줄이 가입일(예: 2027-04-01)
            if (leafDates.length > 0 && (!joinD ? true : (joinD === '2026-11-04' && leafDates[0] !== '2026-11-04'))) {
                joinD = leafDates[0];
            }
        }

        if ((!joinD ? true : (joinD === '2026-11-04')) && dateStatsMap instanceof Map) {
            const rootStat = dateStatsMap.get('vj_1');
            if (rootStat && rootStat.minDate) {
                joinD = rootStat.minDate;
            }
        }

        return joinD;
    }

    // 🌟 VJ 모드일 때 최상위 파트너의 가입일 기준 기수로 상단 헤더 기간(시작일~종료일) 지정
    window.syncVjHeaderPeriodToTopRootJoinDate = function(forceApply, dateStatsMap) {
        const curMode = window.currentCanvasMode === 'vj' ? 'vj' : 'vk';
        const modeJustChangedToVj = (curMode === 'vj' && lastCanvasModeForPeriod !== 'vj');
        lastCanvasModeForPeriod = curMode;

        if (curMode !== 'vj') {
            lastSyncedVjRootJoinDate = '';
            return false;
        }

        const rootJoinDate = getVjTopRootJoinDate(dateStatsMap);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rootJoinDate)) return false;

        const bounds = getHalfMonthPeriodBounds(rootJoinDate);
        if (!bounds) return false;

        const inps = findHeaderDateInputs();
        if (!inps) return false;

        const curStart = inps.startInput.value;
        const curEnd = inps.endInput.value;
        const isDefaultNov2026 = (curStart === '2026-11-16' && curEnd === '2026-11-30');
        const joinDateChanged = (rootJoinDate !== lastSyncedVjRootJoinDate);

        if (forceApply ? true : (modeJustChangedToVj ? true : (joinDateChanged ? true : isDefaultNov2026))) {
            lastSyncedVjRootJoinDate = rootJoinDate;
            if (curStart !== bounds.start ? true : (curEnd !== bounds.end)) {
                inps.startInput.value = bounds.start;
                inps.endInput.value = bounds.end;
                return true;
            }
        }
        return false;
    };

    // 1. 현재 모드의 매출 데이터 스캔 및 최초매출일/최종매출일 & VJ 헤더 기수 동기화
    window.syncAllMembersFirstAndLastSalesDates = function(forceHeaderSync) {
        const isVjMode = (window.currentCanvasMode === 'vj');
        const allSales = Array.isArray(window.allSalesData)
            ? window.allSalesData
            : (Array.isArray(window.integrated_sales_history) ? window.integrated_sales_history : []);

        const dateStatsMap = new Map();

        allSales.forEach(function(s) {
            if (!s) return;
            const rawMemberId = String(s.member_id ? s.member_id : (s.memberId ? s.memberId : (s.id ? s.id : ''))).trim();
            if (!rawMemberId) return;

            const upperId = rawMemberId.toUpperCase();
            if (isVjMode && upperId.indexOf('VK-') === 0) return;
            if (!isVjMode && upperId.indexOf('VJ-') === 0) return;

            const mKey = modeSafeId(rawMemberId);
            if (!mKey) return;

            const dStr = cleanDate(s.transaction_date ? s.transaction_date : (s.sales_date ? s.sales_date : (s.buy_date ? s.buy_date : s.date)));
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;

            const rawCv = s.cv !== undefined ? s.cv : s.sales_cv;
            const rawPv = s.pv !== undefined ? s.pv : s.sales_pv;
            const cvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(rawCv) : Number(String(rawCv ? rawCv : '0').replace(/[^0-9.-]/g, ''));
            const pvVal = typeof window.parseCommaNumber === 'function' ? window.parseCommaNumber(rawPv) : Number(String(rawPv ? rawPv : '0').replace(/[^0-9.-]/g, ''));
            if (cvVal <= 0 && pvVal <= 0) return;

            if (!dateStatsMap.has(mKey)) {
                dateStatsMap.set(mKey, { minDate: dStr, maxDate: dStr });
            } else {
                const st = dateStatsMap.get(mKey);
                if (dStr < st.minDate) st.minDate = dStr;
                if (dStr > st.maxDate) st.maxDate = dStr;
            }
        });

        // 🌟 VJ 모드일 때 최상위 파트너의 가입일 기준 기수로 헤더 날짜 자동 세팅!
        const headerUpdated = window.syncVjHeaderPeriodToTopRootJoinDate(Boolean(forceHeaderSync), dateStatsMap);

        // 메모리상의 트리 노드에 최초매출일 / 최종매출일 동기화
        function updateNodeDates(n) {
            if (!n) return;
            const rawId = n.id ? n.id : n.member_id;
            const k = modeSafeId(rawId);
            const stat = k ? dateStatsMap.get(k) : null;

            if (stat) {
                n.firstSales = stat.minDate;
                n.first_sales_date = stat.minDate;
                n.firstSaleDate = stat.minDate;
                n.lastSales = stat.maxDate;
                n.last_sales_date = stat.maxDate;
                n.lastSaleDate = stat.maxDate;
                n.recentSalesDate = stat.maxDate;
            } else if (isVjMode) {
                n.firstSales = '-';
                n.first_sales_date = '-';
                n.firstSaleDate = '-';
                n.lastSales = '-';
                n.last_sales_date = '-';
                n.lastSaleDate = '-';
                n.recentSalesDate = '-';
            }

            if (n.left && typeof n.left === 'object') updateNodeDates(n.left);
            if (n.right && typeof n.right === 'object') updateNodeDates(n.right);
            if (Array.isArray(n.children)) {
                n.children.forEach(function(c) { updateNodeDates(c); });
            }
        }

        if (window.treeData) updateNodeDates(window.treeData);

        if (window.flatMembersData && typeof window.flatMembersData === 'object') {
            Object.keys(window.flatMembersData).forEach(function(key) {
                updateNodeDates(window.flatMembersData[key]);
            });
        }
        if (window.memberMap instanceof Map) {
            window.memberMap.forEach(function(m) {
                updateNodeDates(m);
            });
        }

        // 화면에 렌더링된 계보도 카드(.node-card) 하단 2줄(최초매출일/최종매출일) 정밀 교체
        document.querySelectorAll('.node-card').forEach(function(card) {
            const cId = card.getAttribute('data-member-id') ? card.getAttribute('data-member-id') : (card.id ? card.id.replace(/^card_/, '') : '');
            if (!cId) return;
            const stat = dateStatsMap.get(modeSafeId(cId));

            const leafEls = Array.from(card.querySelectorAll('div, span, p')).filter(function(el) {
                if (el.children.length > 0) return false;
                if (el.closest('.bs-card-top-badges')) return false;
                if (el.classList.contains('node-pos-badge')) return false;
                return true;
            });

            const dateLikeEls = leafEls.filter(function(el) {
                const t = String(el.innerText ? el.innerText : '').trim();
                return /^\d{4}-\d{2}-\d{2}$/.test(t) ? true : (t === '-' ? true : (t.indexOf('최초') !== -1 ? true : (t.indexOf('최종') !== -1)));
            });

            if (stat) {
                if (dateLikeEls.length >= 3) {
                    const firstSaleEl = dateLikeEls[dateLikeEls.length - 2];
                    const lastSaleEl = dateLikeEls[dateLikeEls.length - 1];
                    if (firstSaleEl.innerText !== stat.minDate) firstSaleEl.innerText = stat.minDate;
                    if (lastSaleEl.innerText !== stat.maxDate) lastSaleEl.innerText = stat.maxDate;
                } else if (dateLikeEls.length === 2) {
                    const firstSaleEl = dateLikeEls[0];
                    const lastSaleEl = dateLikeEls[1];
                    if (firstSaleEl.innerText !== stat.minDate) firstSaleEl.innerText = stat.minDate;
                    if (lastSaleEl.innerText !== stat.maxDate) lastSaleEl.innerText = stat.maxDate;
                }
            } else if (isVjMode && dateLikeEls.length >= 3) {
                const firstSaleEl = dateLikeEls[dateLikeEls.length - 2];
                const lastSaleEl = dateLikeEls[dateLikeEls.length - 1];
                if (firstSaleEl.innerText === '2026-11-04') firstSaleEl.innerText = '-';
                if (lastSaleEl.innerText === '2026-11-04') lastSaleEl.innerText = '-';
            }
        });

        // 헤더 기수가 변경되었다면 실적 집계 및 배지도 새 기수에 맞춰 즉시 재계산
        if (headerUpdated && typeof window.calculateLocalPerformance === 'function') {
            window.calculateLocalPerformance(window.currentSelectedId);
        }
    };

    // 2. VJ 모드 전환 시 및 트리 로드 시 최상위 파트너 가입일 기준 기수로 즉시 동기화
    const origToggleVj = window.toggleVjCanvasMode;
    if (typeof origToggleVj === 'function' && !origToggleVj._vjPeriodSyncWrappedV39) {
        const wrappedToggleVj = async function() {
            const res = await origToggleVj.apply(this, arguments);
            setTimeout(function() {
                window.syncAllMembersFirstAndLastSalesDates(true);
            }, 80);
            return res;
        };
        wrappedToggleVj._vjPeriodSyncWrappedV39 = true;
        window.toggleVjCanvasMode = wrappedToggleVj;
    }

    const origRenderTree = window.renderTree;
    if (typeof origRenderTree === 'function' && !origRenderTree._salesDateSyncWrappedV39) {
        const wrappedRender = function() {
            window.syncAllMembersFirstAndLastSalesDates(false);
            const res = origRenderTree.apply(this, arguments);
            window.syncAllMembersFirstAndLastSalesDates(false);
            return res;
        };
        wrappedRender._salesDateSyncWrappedV39 = true;
        window.renderTree = wrappedRender;
    }

    const origSaveSales = window.saveAllMemberSalesToTiDB;
    if (typeof origSaveSales === 'function' && !origSaveSales._salesDateSyncWrappedV39) {
        const wrappedSave = async function() {
            const res = await origSaveSales.apply(this, arguments);
            window.syncAllMembersFirstAndLastSalesDates(false);
            if (typeof window.renderTree === 'function') window.renderTree(true);
            return res;
        };
        wrappedSave._salesDateSyncWrappedV39 = true;
        window.saveAllMemberSalesToTiDB = wrappedSave;
    }

    setTimeout(function() { window.syncAllMembersFirstAndLastSalesDates(true); }, 120);
    setInterval(function() { window.syncAllMembersFirstAndLastSalesDates(false); }, 500);
})();
// ============================================================================
// [40] 📌 VJ 모드 상태에서 페이지 새로고침(F5) 시에도 VJ 화면 및 선택 상태 완벽 유지
//      1) VJ/VK 모드 전환 상태를 localStorage(BS_SAVED_CANVAS_MODE_V40)에 실시간 저장
//      2) 새로고침 즉시 초기 API 요청(/api/tree, /api/sales)에 VJ 모드 헤더/쿼리를 자동 주입하여
//         VK 화면으로 돌아가지 않고 처음부터 VJ 계보도 화면으로 렌더링
//      3) 복사 시 문법 에러를 유발하는 백틱(`) 및 파이프(||) 기호 완전 배제
// ============================================================================
(function initPersistVjCanvasModeAcrossReloadV40() {
    const MODE_STORAGE_KEY = 'BS_SAVED_CANVAS_MODE_V40';
    const VJ_SELECTED_ID_KEY = 'BS_SAVED_VJ_SELECTED_ID_V40';

    function getSavedMode() {
        try {
            const m = localStorage.getItem(MODE_STORAGE_KEY);
            return m === 'vj' ? 'vj' : 'main';
        } catch (e) {
            return 'main';
        }
    }

    function saveCurrentMode(mode) {
        try {
            const norm = mode === 'vj' ? 'vj' : 'main';
            localStorage.setItem(MODE_STORAGE_KEY, norm);
            localStorage.setItem('bs_canvas_mode', norm);
            sessionStorage.setItem('bs_canvas_mode', norm);
        } catch (e) {}
    }

    // 1. 스크립트 로드 즉시 저장된 모드가 'vj'이면 전역 상태를 최우선으로 'vj'로 고정!
    const initialSavedMode = getSavedMode();
    if (initialSavedMode === 'vj') {
        window.currentCanvasMode = 'vj';
        if (document.body) {
            document.body.setAttribute('data-canvas-mode', 'vj');
        }
    }

    // 2. 다른 초기화 코드가 부팅 중 window.currentCanvasMode를 'main'으로 덮어쓰지 못하도록 보호하고
    //    fetch 호출 시 VJ 모드 헤더(x-canvas-mode: vj)와 쿼리(_canvasMode=vj)가 누락되지 않게 보장
    const origFetch = window.fetch;
    if (typeof origFetch === 'function' && !origFetch._vjPersistWrappedV40) {
        const wrappedFetch = function(input, init) {
            const activeMode = window.currentCanvasMode === 'vj' ? 'vj' : 'main';
            if (activeMode === 'vj' && typeof input === 'string') {
                const isSimApi = Boolean(
                    input.indexOf('/api/tree') !== -1 ? true :
                    input.indexOf('/api/sales') !== -1 ? true :
                    input.indexOf('/api/members') !== -1 ? true :
                    input.indexOf('/api/performance') !== -1
                );
                if (isSimApi) {
                    let newUrl = input;
                    if (newUrl.indexOf('_canvasMode=') === -1) {
                        const sep = newUrl.indexOf('?') === -1 ? '?' : '&';
                        newUrl = newUrl + sep + '_canvasMode=vj';
                    }
                    const newInit = init ? Object.assign({}, init) : {};
                    const hdrs = newInit.headers ? Object.assign({}, newInit.headers) : {};
                    hdrs['x-canvas-mode'] = 'vj';
                    newInit.headers = hdrs;
                    return origFetch.call(this, newUrl, newInit);
                }
            }
            return origFetch.apply(this, arguments);
        };
        wrappedFetch._vjPersistWrappedV40 = true;
        window.fetch = wrappedFetch;
    }

    // 3. 상단 헤더의 [VJ] 토글 스위치 버튼 UI를 현재 모드(VJ / 기본)에 맞춰 동기화
    window.syncVjToggleSwitchButtonUI = function() {
        const isVj = (window.currentCanvasMode === 'vj');
        if (document.body) {
            document.body.setAttribute('data-canvas-mode', isVj ? 'vj' : 'main');
        }

        const vjBtn = document.getElementById('bsVjCanvasToggleBtn');
        if (vjBtn) {
            if (isVj) {
                vjBtn.style.setProperty('background', 'linear-gradient(135deg, #2563eb, #1d4ed8)', 'important');
                vjBtn.style.setProperty('border-color', '#60a5fa', 'important');
                vjBtn.style.setProperty('color', '#ffffff', 'important');
                vjBtn.style.setProperty('box-shadow', '0 0 12px rgba(37, 99, 235, 0.6)', 'important');
            } else {
                vjBtn.style.setProperty('background', '#1f2937', 'important');
                vjBtn.style.setProperty('border-color', '#4b5563', 'important');
                vjBtn.style.setProperty('color', '#9ca3af', 'important');
                vjBtn.style.setProperty('box-shadow', 'none', 'important');
            }
        }

        if (typeof window.syncHeaderVjResetButtonState === 'function') {
            window.syncHeaderVjResetButtonState();
        }
    };

    // 4. [VJ] 스위치 클릭 함수(toggleVjCanvasMode) 호출 시 변경된 모드를 즉시 저장
    const origToggleVj = window.toggleVjCanvasMode;
    if (typeof origToggleVj === 'function' && !origToggleVj._persistModeWrappedV40) {
        const wrappedToggle = async function(e) {
            const res = await origToggleVj.apply(this, arguments);
            const cur = window.currentCanvasMode === 'vj' ? 'vj' : 'main';
            saveCurrentMode(cur);
            window.syncVjToggleSwitchButtonUI();
            return res;
        };
        wrappedToggle._persistModeWrappedV40 = true;
        window.toggleVjCanvasMode = wrappedToggle;
    }

    // 5. VJ 모드에서 카드 클릭 시 선택된 파트너 ID를 기억해 두었다가 새로고침 후 복원
    const origExecClick = window.executeNodeSingleClick;
    if (typeof origExecClick === 'function' && !origExecClick._vjSelectSaveWrappedV40) {
        const wrappedClick = async function(id) {
            if (window.currentCanvasMode === 'vj' && id && String(id).toUpperCase().indexOf('VJ-') === 0) {
                try { localStorage.setItem(VJ_SELECTED_ID_KEY, String(id)); } catch (e) {}
            }
            return await origExecClick.apply(this, arguments);
        };
        wrappedClick._vjSelectSaveWrappedV40 = true;
        window.executeNodeSingleClick = wrappedClick;
    }

    // 6. 만약 페이지 부팅 과정에서 기본(VK) 트리가 먼저 로드되었더라도,
    //    저장된 모드가 'vj'이면 즉시 VJ 데이터로 재호출하여 VJ 화면을 완벽 복원!
    async function ensureVjScreenRestoredOnBoot() {
        if (getSavedMode() !== 'vj') {
            window.syncVjToggleSwitchButtonUI();
            return;
        }

        window.currentCanvasMode = 'vj';
        window.syncVjToggleSwitchButtonUI();

        const rootNode = typeof window.getAbsoluteTopRoot === 'function' ? window.getAbsoluteTopRoot() : window.treeData;
        const rootId = rootNode && rootNode.id ? String(rootNode.id).toUpperCase() : '';

        // 현재 로드된 루트가 VJ-가 아니면(즉, VK 데이터가 로드되었으면) 즉시 VJ 트리와 매출 데이터를 다시 불러옴
        if (rootId.indexOf('VJ-') !== 0) {
            if (typeof window.fetchTreeData === 'function') {
                try { await window.fetchTreeData(true); } catch (e) {}
            }
        }

        setTimeout(function() {
            window.syncVjToggleSwitchButtonUI();
            if (typeof window.syncAllMembersFirstAndLastSalesDates === 'function') {
                window.syncAllMembersFirstAndLastSalesDates(true);
            }

            // 직전에 선택했던 VJ 파트너 카드가 있으면 선택 상태 복원 (없으면 VJ-001 선택)
            let savedVjTarget = '';
            try { savedVjTarget = localStorage.getItem(VJ_SELECTED_ID_KEY) ? localStorage.getItem(VJ_SELECTED_ID_KEY) : ''; } catch (e) {}
            const targetNode = (savedVjTarget && typeof window.findMemberNode === 'function') ? window.findMemberNode(savedVjTarget) : null;
            const finalTargetId = targetNode ? targetNode.id : 'VJ-001';

            if (typeof window.executeNodeSingleClick === 'function' && typeof window.findMemberNode === 'function' && window.findMemberNode(finalTargetId)) {
                window.executeNodeSingleClick(finalTargetId);
            }
        }, 180);
    }

    setTimeout(ensureVjScreenRestoredOnBoot, 80);
    setTimeout(ensureVjScreenRestoredOnBoot, 400);
})();
// ============================================================================
// [41]~[45] 통합 패치 블록 [Version-3.7] (하위내역 상단 전체 누적 PV 좌/우 표시 & 누적 PV 기준 소실적 판별·부족 PV 보정)
// - Update: Version-3.7
// - 1) 하위내역 표 최상단 표기를 '전체 누적 PV (좌측 / 우측)'로 정정
// - 2) 소실적 라인 판별 기준을 전체 누적 PV(accAPV vs accBPV)로 통일하여, 4기수 합계 기준 부족 PV·달성률 및
//      소실적 라인 붉은 강조 테두리·'★ 소실적' 마킹이 실제 소실적 라인에 정확히 표시되도록 보정
// - 3) VK/VJ 모드별 독립 기간설정, 최상위 파트너 위쪽 드래그·휠 스크롤 차단, 디렉터 클릭 깜빡임 0ms 제거 유지
// - 4) 품위유지 상향/하향 달성 표시 규정 및 비지네스 내비게이터 드래그 이동, [닫기 X], [내용 맞춤], ESC 키 유지
// ============================================================================
(function initUnifiedSimulatorPatchesVersion3_7() {
    var PATCH_VERSION = 'Version-3.7';
    var isClampingTransform = false;
    var isProgrammaticDateUpdate = false;
    var isEnforcingDomSync = false;
    var pendingPromptAnswer = null;
    var pendingPromptQuestion = '';
    var lastInteractionContext = null;
    var MOVED_STATE_KEY = 'BS_LAST_MOVED_PARTNER_STATE_V43';

    var indexedSalesCount = -1;
    var indexedDomCardCount = -1;
    var indexedFirstCardId = '';
    var indexedPeriodKey = '';
    var indexedMode = '';

    var modePeriodStoreV37 = { vk: null, vj: null };
    var userManuallyChangedPeriodV37 = { vk: false, vj: false };
    var lastAppliedCanvasModeV37 = '';

    var salesByMemberNormMap = new Map();
    var memberNodeByNormMap = new Map();
    var memberNormByNameMap = new Map();
    var initialRawRankByNormMap = new Map();
    var binaryChildrenByParentNormMap = new Map();
    var sublineSetsByNormMap = new Map();
    var computedMetricsByNormMap = new Map();
    var periodRankByNormMap = new Map();
    var cachedBadgeHtmlByPeriodAndNormMap = new Map();
    var lastDomBadgeRenderSig = '';
    var activeTreeObserver = null;
    var observedTreeContainerEl = null;

    var navDragState = {
        isDragging: false,
        hasMoved: false,
        targetEl: null,
        startX: 0,
        startY: 0,
        origLeft: 0,
        origTop: 0
    };

    var KNOWN_RANKS = [
        'CROWN', 'RED DIAMOND', 'BLUE DIAMOND', 'GREEN DIAMOND',
        'DIAMOND', 'EMERALD', 'DIRECTOR', 'MANIA', 'MEMBER', 'GUEST'
    ];
    var RANK_LEVEL_MAP = {
        'GUEST': 1, 'MEMBER': 2, 'MANIA': 3, 'DIRECTOR': 4, 'EMERALD': 5,
        'DIAMOND': 6, 'GREEN DIAMOND': 7, 'BLUE DIAMOND': 8, 'RED DIAMOND': 9, 'CROWN': 10
    };
    var LEVEL_TO_RANK_NAME = {
        1: 'GUEST', 2: 'MEMBER', 3: 'MANIA', 4: 'DIRECTOR', 5: 'EMERALD',
        6: 'DIAMOND', 7: 'GREEN DIAMOND', 8: 'BLUE DIAMOND', 9: 'RED DIAMOND', 10: 'CROWN'
    };

    var RANK_COLOR_MAP = {
        'GUEST': '#94a3b8',
        'MEMBER': '#38bdf8',
        'MANIA': '#4ade80',
        'DIRECTOR': '#fbbf24',
        'EMERALD': '#34d399',
        'DIAMOND': '#a78bfa',
        'GREEN DIAMOND': '#4ade80',
        'BLUE DIAMOND': '#60a5fa',
        'RED DIAMOND': '#f87171',
        'CROWN': '#fcd34d'
    };

    var MAINT_REQ_CV_LIST = [
        { rank: 'CROWN', level: 10, cv: 135000000 },
        { rank: 'RED DIAMOND', level: 9, cv: 65000000 },
        { rank: 'BLUE DIAMOND', level: 8, cv: 34000000 },
        { rank: 'GREEN DIAMOND', level: 7, cv: 19000000 },
        { rank: 'DIAMOND', level: 6, cv: 10000000 },
        { rank: 'EMERALD', level: 5, cv: 3500000 },
        { rank: 'DIRECTOR', level: 4, cv: 2100000 }
    ];

    function detectActiveCanvasModeV37() {
        var firstCard = document.querySelector('.node-card');
        if (firstCard) {
            var cardTxt = String(firstCard.innerText ? firstCard.innerText : '');
            if (/VJ-\d+/i.test(cardTxt)) return 'vj';
            if (/VK-\d+/i.test(cardTxt)) return 'vk';
        }
        var rawMode = String(window.currentCanvasMode ? window.currentCanvasMode : (window.canvasMode ? window.canvasMode : '')).trim().toLowerCase();
        if (rawMode === 'vj') return 'vj';
        if (window.treeData) {
            var rootId = String(window.treeData.id ? window.treeData.id : (window.treeData.member_id ? window.treeData.member_id : '')).trim().toUpperCase();
            if (rootId.indexOf('VJ-') === 0) return 'vj';
        }
        return 'vk';
    }

    function normNumStr(val) {
        if (!val) return '';
        var s = '';
        if (typeof val === 'object') {
            s = val.id ? val.id : (val.member_id ? val.member_id : (val.memberId ? val.memberId : ''));
        } else {
            s = String(val);
        }
        var cleaned = String(s).trim().toLowerCase();
        if (!cleaned ? true : (cleaned === '-')) return '';
        var prefix = '';
        if (cleaned.indexOf('vj') === 0) prefix = 'vj_';
        else if (cleaned.indexOf('vk') === 0) prefix = 'vk_';
        else prefix = detectActiveCanvasModeV37() + '_';

        var numPart = cleaned.replace(/^v[kj]-?0*/, '');
        if (!numPart) numPart = '0';
        return prefix + numPart;
    }

    function parseNum(val) {
        if (typeof val === 'number') return isNaN(val) ? 0 : val;
        var cleaned = String(val ? val : '').replace(/[^0-9.-]/g, '');
        var n = Number(cleaned);
        return isNaN(n) ? 0 : n;
    }

    function cleanDate(val) {
        if (!val) return '';
        var s = String(val).trim().replace(/[./]/g, '-');
        if (/^\d{4}$/.test(s)) {
            var defaultYear = (detectActiveCanvasModeV37() === 'vj') ? '2027-' : '2026-';
            return defaultYear + s.substring(0, 2) + '-' + s.substring(2, 4);
        }
        if (/^\d{8}$/.test(s)) {
            return s.substring(0, 4) + '-' + s.substring(4, 6) + '-' + s.substring(6, 8);
        }
        var m = s.match(/^(\d{4}-\d{1,2}-\d{1,2})/);
        if (m) {
            var p = m[1].split('-');
            return p[0] + '-' + String(p[1]).padStart(2, '0') + '-' + String(p[2]).padStart(2, '0');
        }
        return '';
    }

    function getLastDayOfMonthV37(year, month) {
        return new Date(year, month, 0).getDate();
    }

    function dateStrToHalfMonthPeriodV37(dateStr) {
        var cleaned = cleanDate(dateStr);
        if (!cleaned) return null;
        var p = cleaned.split('-');
        var y = parseInt(p[0], 10);
        var m = parseInt(p[1], 10);
        var d = parseInt(p[2], 10);
        var mPad = String(m).padStart(2, '0');
        if (d <= 15) {
            return {
                startDate: y + '-' + mPad + '-01',
                endDate: y + '-' + mPad + '-15'
            };
        } else {
            var lastD = getLastDayOfMonthV37(y, m);
            return {
                startDate: y + '-' + mPad + '-16',
                endDate: y + '-' + mPad + '-' + String(lastD).padStart(2, '0')
            };
        }
    }

    function getTodayRealDateStrV37() {
        var now = new Date();
        var y = now.getFullYear();
        var m = String(now.getMonth() + 1).padStart(2, '0');
        var d = String(now.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + d;
    }

    function getCurrentRealDatePeriodV37() {
        return dateStrToHalfMonthPeriodV37(getTodayRealDateStrV37());
    }

    function extractJoinDateFromNodeObjV37(node) {
        if (!node ? true : typeof node !== 'object') return '';
        var raw = node.join_date ? node.join_date
            : (node.joinDate ? node.joinDate
            : (node.reg_date ? node.reg_date
            : (node.regDate ? node.regDate
            : (node.entry_date ? node.entry_date
            : (node.entryDate ? node.entryDate
            : (node.created_at ? node.created_at : node.date))))));
        return cleanDate(raw);
    }

    function getTopMostPartnerJoinDateV37(mode) {
        var targetMode = mode ? mode : detectActiveCanvasModeV37();

        var topCard = findTopMostPartnerCard();
        if (topCard) {
            var topCardId = extractMemberIdFromCardEl(topCard);
            var isCardMatchingMode = (targetMode === 'vj') ? (topCardId.indexOf('VJ-') === 0) : (topCardId.indexOf('VK-') === 0);
            if (isCardMatchingMode) {
                var nObj = memberNodeByNormMap.get(normNumStr(topCardId));
                var dFromNode = extractJoinDateFromNodeObjV37(nObj);
                if (dFromNode) return dFromNode;

                if (typeof window.findMemberNode === 'function') {
                    try {
                        var foundN = window.findMemberNode(topCardId);
                        var dFromFound = extractJoinDateFromNodeObjV37(foundN);
                        if (dFromFound) return dFromFound;
                    } catch (e) {}
                }

                var cardTxt = String(topCard.innerText ? topCard.innerText : '');
                var dateMatches = cardTxt.match(/\d{4}-\d{2}-\d{2}/g);
                if (dateMatches && dateMatches.length > 0) {
                    return dateMatches[0];
                }
            }
        }

        var treeRoot = (targetMode === 'vj' && window.vjTreeData) ? window.vjTreeData : window.treeData;
        if (treeRoot) {
            var rootId = String(treeRoot.id ? treeRoot.id : (treeRoot.member_id ? treeRoot.member_id : '')).trim().toUpperCase();
            var rootMatchesMode = (targetMode === 'vj') ? (rootId.indexOf('VJ-') === 0) : (rootId.indexOf('VK-') === 0);
            if (rootMatchesMode) {
                var dFromRoot = extractJoinDateFromNodeObjV37(treeRoot);
                if (dFromRoot) return dFromRoot;
            }
        }

        var flatLists = [window.vjFlatMembersData, window.flatMembersData, window.membersData];
        for (var i = 0; i < flatLists.length; i++) {
            var arr = flatLists[i];
            if (!Array.isArray(arr) ? true : arr.length === 0) continue;
            var modeMembers = arr.filter(function(m) {
                if (!m) return false;
                var mid = String(m.id ? m.id : (m.member_id ? m.member_id : (m.memberId ? m.memberId : ''))).trim().toUpperCase();
                return (targetMode === 'vj') ? (mid.indexOf('VJ-') === 0) : (mid.indexOf('VK-') === 0);
            });
            if (modeMembers.length > 0) {
                var rootMember = modeMembers.find(function(m) {
                    var p = m.parent_id ? m.parent_id : (m.sponsor_id ? m.sponsor_id : '');
                    return !p || String(p).trim() === '' || String(p).trim() === '-';
                }) || modeMembers[0];
                var dFromFlat = extractJoinDateFromNodeObjV37(rootMember);
                if (dFromFlat) return dFromFlat;
            }
        }

        return '';
    }

    function getDefaultPeriodForModeV37(mode) {
        var activeMode = mode ? mode : detectActiveCanvasModeV37();
        var currentRealPeriod = getCurrentRealDatePeriodV37();

        if (activeMode !== 'vj') {
            return currentRealPeriod;
        }

        var topJoinDate = getTopMostPartnerJoinDateV37('vj');
        if (!topJoinDate) {
            return currentRealPeriod;
        }

        var todayStr = getTodayRealDateStrV37();
        if (todayStr > topJoinDate) {
            return currentRealPeriod;
        }

        var joinPeriod = dateStrToHalfMonthPeriodV37(topJoinDate);
        return joinPeriod ? joinPeriod : currentRealPeriod;
    }

    function isEntryMatchingCurrentMode(rawId) {
        var up = String(rawId ? rawId : '').trim().toUpperCase();
        if (!up) return false;
        var activeMode = detectActiveCanvasModeV37();
        if (activeMode === 'vj') {
            if (up.indexOf('VK-') === 0) return false;
            return true;
        } else {
            if (up.indexOf('VJ-') === 0) return false;
            return true;
        }
    }

    function getAllActiveSalesArray() {
        var activeMode = detectActiveCanvasModeV37();
        var primaryArr = null;

        if (activeMode === 'vj') {
            if (Array.isArray(window.vjSalesData) && window.vjSalesData.length > 0) {
                primaryArr = window.vjSalesData;
            } else if (Array.isArray(window.allVjSalesData) && window.allVjSalesData.length > 0) {
                primaryArr = window.allVjSalesData;
            }
        }

        if (!primaryArr) {
            if (Array.isArray(window.allSalesData) && window.allSalesData.length > 0) {
                primaryArr = window.allSalesData;
            } else if (Array.isArray(window.integrated_sales_history) && window.integrated_sales_history.length > 0) {
                primaryArr = window.integrated_sales_history;
            } else if (Array.isArray(window.salesData) && window.salesData.length > 0) {
                primaryArr = window.salesData;
            }
        }

        if (!Array.isArray(primaryArr)) return [];

        var filtered = [];
        var seenObj = new Set();
        var seenSaleId = new Set();

        for (var i = 0; i < primaryArr.length; i++) {
            var item = primaryArr[i];
            if (!item ? true : seenObj.has(item)) continue;
            seenObj.add(item);

            var rawMid = String(item.member_id ? item.member_id : (item.memberId ? item.memberId : (item.id ? item.id : ''))).trim();
            if (rawMid && !isEntryMatchingCurrentMode(rawMid)) continue;

            var explicitSaleId = item.sale_id ? item.sale_id : (item.sales_id ? item.sales_id : (item.history_id ? item.history_id : (item.id && item.member_id ? item.id : '')));
            if (explicitSaleId) {
                var sKey = String(explicitSaleId).trim();
                if (seenSaleId.has(sKey)) continue;
                seenSaleId.add(sKey);
            }

            filtered.push(item);
        }
        return filtered;
    }

    function extractMemberIdFromCardEl(cardEl) {
        if (!cardEl) return '';
        var cachedAttr = cardEl.getAttribute('data-member-id');
        if (cachedAttr && /V[KJ]-\d+/i.test(cachedAttr)) {
            return cachedAttr.trim().toUpperCase();
        }
        var txt = String(cardEl.innerText ? cardEl.innerText : '');
        var matches = txt.match(/V[KJ]-\d+/gi);
        if (matches && matches.length > 0) {
            var foundId = matches[0].toUpperCase();
            cardEl.setAttribute('data-member-id', foundId);
            return foundId;
        }
        if (cardEl.id && /V[KJ]-\d+/i.test(cardEl.id)) {
            var m0 = cardEl.id.match(/(V[KJ]-\d+)/i);
            if (m0 && m0[1]) {
                var id0 = m0[1].toUpperCase();
                cardEl.setAttribute('data-member-id', id0);
                return id0;
            }
        }
        return '';
    }

    function extractMemberNameFromCardEl(cardEl, cleanId) {
        if (!cardEl) return '';
        var lines = String(cardEl.innerText ? cardEl.innerText : '').split('\n').map(function(s) { return s.trim(); }).filter(Boolean);
        for (var i = 0; i < lines.length; i++) {
            if (lines[i].toUpperCase() === cleanId && i + 1 < lines.length) {
                var candidate = lines[i + 1];
                if (KNOWN_RANKS.indexOf(candidate.toUpperCase()) === -1) {
                    return candidate;
                }
            }
        }
        return '';
    }

    function extractRankFromCardDOM(cardEl, fallbackRank) {
        if (cardEl) {
            var leafEls = cardEl.querySelectorAll('div, span');
            for (var i = 0; i < leafEls.length; i++) {
                var el = leafEls[i];
                if (el.children.length > 0) continue;
                if (el.closest('.bs-custom-badge-layer-v44') ? true : el.closest('.bs-card-top-badges')) continue;
                var txt = String(el.innerText ? el.innerText : '').trim().toUpperCase();
                if (KNOWN_RANKS.indexOf(txt) !== -1) {
                    return txt;
                }
            }
        }
        return fallbackRank ? String(fallbackRank).trim().toUpperCase() : 'GUEST';
    }

    function enforceCardDOMRankTitleV37(cardEl, mNorm, targetRankName, sortKeyNum) {
        if (!cardEl ? true : !targetRankName) return;
        var finalRank = String(targetRankName).trim().toUpperCase();
        if (mNorm && sortKeyNum) {
            periodRankByNormMap.set(sortKeyNum + '_' + mNorm, finalRank);
        }

        if (cardEl.getAttribute('data-rank') !== finalRank) {
            cardEl.setAttribute('data-rank', finalRank);
        }

        var leafEls = cardEl.querySelectorAll('div, span');
        for (var i = 0; i < leafEls.length; i++) {
            var el = leafEls[i];
            if (el.children.length > 0) continue;
            if (el.closest('.bs-custom-badge-layer-v44') ? true : el.closest('.bs-card-top-badges')) continue;
            var txt = String(el.innerText ? el.innerText : '').trim().toUpperCase();
            if (KNOWN_RANKS.indexOf(txt) !== -1) {
                if (txt !== finalRank) {
                    el.innerText = finalRank;
                }
                if (RANK_COLOR_MAP[finalRank]) {
                    el.style.setProperty('color', RANK_COLOR_MAP[finalRank], 'important');
                }
                break;
            }
        }
    }

    function fastApplyCachedRanksAndBadgesToAllCardsV37() {
        if (isEnforcingDomSync) return;
        var cards = document.querySelectorAll('.node-card');
        if (!cards ? true : cards.length === 0) return;

        var pKeys = getActiveHeaderPeriodKeysV44();
        var topCard = findTopMostPartnerCard();
        var topMostNormId = topCard ? normNumStr(extractMemberIdFromCardEl(topCard)) : '';

        isEnforcingDomSync = true;
        try {
            for (var i = 0; i < cards.length; i++) {
                var card = cards[i];
                var memberId = extractMemberIdFromCardEl(card);
                if (!memberId) continue;
                var mNorm = normNumStr(memberId);
                var pKey = pKeys.sortKeyNum + '_' + mNorm;

                if (periodRankByNormMap.has(pKey)) {
                    var cachedRank = periodRankByNormMap.get(pKey);
                    enforceCardDOMRankTitleV37(card, mNorm, cachedRank, pKeys.sortKeyNum);
                }

                var oldBadges = card.querySelectorAll('.bs-card-top-badges');
                for (var o = 0; o < oldBadges.length; o++) {
                    if (oldBadges[o].style.display !== 'none') oldBadges[o].style.display = 'none';
                }

                if (cachedBadgeHtmlByPeriodAndNormMap.has(pKey)) {
                    var badgeInfo = cachedBadgeHtmlByPeriodAndNormMap.get(pKey);
                    var badgeWrap = card.querySelector('.bs-custom-badge-layer-v44');
                    if (!badgeInfo ? true : !badgeInfo.html) {
                        if (badgeWrap) badgeWrap.remove();
                    } else {
                        card.style.setProperty('overflow', 'visible', 'important');
                        if (!badgeWrap) {
                            badgeWrap = document.createElement('div');
                            badgeWrap.className = 'bs-custom-badge-layer-v44';
                            card.appendChild(badgeWrap);
                        }
                        badgeWrap.setAttribute('data-badge-member-id', memberId);

                        var isTopMost = (mNorm === topMostNormId);
                        var targetCss = isTopMost
                            ? 'position:absolute !important; top:6px !important; left:calc(100% + 5px) !important; display:flex !important; flex-direction:column !important; gap:4px !important; z-index:999 !important; pointer-events:auto !important;'
                            : 'position:absolute !important; top:-9px !important; left:-2px !important; right:-2px !important; width:calc(100% + 4px) !important; display:flex !important; flex-direction:row !important; justify-content:' + badgeInfo.justify + ' !important; z-index:999 !important; pointer-events:auto !important;';

                        if (badgeWrap.style.cssText !== targetCss) {
                            badgeWrap.style.cssText = targetCss;
                        }
                        if (badgeWrap.innerHTML !== badgeInfo.html) {
                            badgeWrap.innerHTML = badgeInfo.html;
                        }
                    }
                }
            }
        } finally {
            isEnforcingDomSync = false;
        }
    }

    // ========================================================================
    // [42] 최상위 파트너 카드 위쪽으로 마우스 드래그 및 휠 스크롤 이동 완전 차단
    // ========================================================================
    var TOP_CEILING_GAP_PX = 28;

    function findTopMostPartnerCard() {
        var cards = document.querySelectorAll('.node-card');
        if (!cards ? true : cards.length === 0) return null;
        var topCard = null;
        var minTop = Infinity;
        for (var i = 0; i < cards.length; i++) {
            var c = cards[i];
            if (c.offsetParent === null) continue;
            var rect = c.getBoundingClientRect();
            if (rect.height === 0 && rect.width === 0) continue;
            if (rect.top < minTop) {
                minTop = rect.top;
                topCard = c;
            }
        }
        return topCard;
    }

    function getCanvasViewportAndLayer(topCard) {
        if (!topCard) return null;
        var transformedLayer = null;
        var scrollableContainer = null;
        var curr = topCard.parentElement;

        while (curr && curr !== document.body && curr !== document.documentElement) {
            var style = window.getComputedStyle(curr);
            var inlineTf = curr.style && curr.style.transform ? curr.style.transform : '';
            var compTf = style.transform ? style.transform : '';
            if (!transformedLayer && ((inlineTf && inlineTf !== 'none') ? true : (compTf && compTf !== 'none'))) {
                transformedLayer = curr;
            }
            if (!scrollableContainer && (curr.scrollHeight > curr.clientHeight + 2) && (style.overflowY === 'auto' ? true : (style.overflowY === 'scroll'))) {
                scrollableContainer = curr;
            }
            curr = curr.parentElement;
        }

        if (!transformedLayer) {
            var tc = document.getElementById('treeContainer');
            if (tc) {
                var tcTf = window.getComputedStyle(tc).transform;
                if (tcTf && tcTf !== 'none') {
                    transformedLayer = tc;
                } else if (tc.firstElementChild) {
                    var childTf = window.getComputedStyle(tc.firstElementChild).transform;
                    if (childTf && childTf !== 'none') transformedLayer = tc.firstElementChild;
                }
            }
        }

        if (!transformedLayer) {
            transformedLayer = topCard.parentElement;
        }
        var scrollViewport = scrollableContainer
            ? scrollableContainer
            : ((transformedLayer && transformedLayer.parentElement) ? transformedLayer.parentElement : document.body);

        return { layer: transformedLayer, viewport: scrollViewport, scrollable: scrollableContainer };
    }

    function getViewportTopBoundaryY(viewportEl) {
        var ceilingY = 56 + TOP_CEILING_GAP_PX;
        var headerEl = document.querySelector('header, .header, .top-bar');
        if (headerEl) {
            var hRect = headerEl.getBoundingClientRect();
            if (hRect.bottom > 0 && hRect.bottom < 160) {
                ceilingY = hRect.bottom + TOP_CEILING_GAP_PX;
            }
        }
        if (viewportEl && viewportEl !== document.body) {
            var vRect = viewportEl.getBoundingClientRect();
            var vTopWithGap = vRect.top + TOP_CEILING_GAP_PX;
            if (vTopWithGap > ceilingY) ceilingY = vTopWithGap;
        }
        return ceilingY;
    }

    function applyClampedTranslateY(layerEl, deltaY) {
        if (!layerEl) return;
        var compStyle = window.getComputedStyle(layerEl);
        var matrixStr = compStyle.transform;
        if (!matrixStr ? true : (matrixStr === 'none')) return;
        var match = matrixStr.match(/matrix\(([^)]+)\)/);
        if (!match ? true : !match[1]) return;
        var parts = match[1].split(',').map(function(v) { return parseFloat(v.trim()); });
        if (parts.length < 6) return;

        var scaleX = parts[0];
        var skewY = parts[1];
        var skewX = parts[2];
        var scaleY = parts[3];
        var tx = parts[4];
        var newTy = Math.round((parts[5] - deltaY) * 100) / 100;

        if (typeof window.panY === 'number') window.panY = newTy;
        if (typeof window.translateY === 'number') window.translateY = newTy;
        if (typeof window.pointY === 'number') window.pointY = newTy;
        if (typeof window.offsetY === 'number') window.offsetY = newTy;
        if (typeof window.canvasY === 'number') window.canvasY = newTy;
        if (window.panState && typeof window.panState.y === 'number') window.panState.y = newTy;
        if (window.viewState && typeof window.viewState.y === 'number') window.viewState.y = newTy;

        var inlineTf = String(layerEl.style.transform ? layerEl.style.transform : '');
        isClampingTransform = true;
        try {
            if (skewY === 0 && skewX === 0 && Math.abs(scaleX - scaleY) < 0.0001) {
                if (inlineTf.indexOf('translate3d') !== -1) {
                    layerEl.style.transform = 'translate3d(' + tx + 'px, ' + newTy + 'px, 0px) scale(' + scaleX + ')';
                } else {
                    layerEl.style.transform = 'translate(' + tx + 'px, ' + newTy + 'px) scale(' + scaleX + ')';
                }
            } else {
                layerEl.style.transform = 'matrix(' + scaleX + ', ' + skewY + ', ' + skewX + ', ' + scaleY + ', ' + tx + ', ' + newTy + ')';
            }
        } finally {
            isClampingTransform = false;
        }
    }

    window.clampCanvasTopPartnerBoundaryV42 = function() {
        if (isClampingTransform ? true : navDragState.isDragging) return;
        var topCard = findTopMostPartnerCard();
        if (!topCard) return;
        var ctx = getCanvasViewportAndLayer(topCard);
        if (!ctx) return;

        var ceilingY = getViewportTopBoundaryY(ctx.viewport);
        var cardRect = topCard.getBoundingClientRect();
        var overDraggedDownPx = cardRect.top - ceilingY;

        if (overDraggedDownPx > 0.5) {
            if (ctx.scrollable && ctx.scrollable.scrollTop < overDraggedDownPx) {
                ctx.scrollable.scrollTop += overDraggedDownPx;
            }
            if (ctx.layer) {
                applyClampedTranslateY(ctx.layer, overDraggedDownPx);
            }
        }
    };

    function ensureTreeContainerMutationObserverV37() {
        var container = document.getElementById('treeContainer') || document.body;
        if (activeTreeObserver && observedTreeContainerEl === container) return;

        if (activeTreeObserver) {
            try { activeTreeObserver.disconnect(); } catch (e) {}
        }

        observedTreeContainerEl = container;
        activeTreeObserver = new MutationObserver(function(mutations) {
            var needsRankRestore = false;
            var needsCeilingClamp = false;

            for (var i = 0; i < mutations.length; i++) {
                var m = mutations[i];
                if (m.type === 'attributes' && m.attributeName === 'style' && !isClampingTransform) {
                    needsCeilingClamp = true;
                } else if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0 && !isEnforcingDomSync) {
                    needsRankRestore = true;
                    needsCeilingClamp = true;
                } else if (m.type === 'characterData' && !isEnforcingDomSync) {
                    var parentEl = m.target && m.target.parentElement;
                    if (parentEl && parentEl.closest && parentEl.closest('.node-card') && !parentEl.closest('.bs-custom-badge-layer-v44')) {
                        needsRankRestore = true;
                    }
                }
            }

            if (needsRankRestore) {
                fastApplyCachedRanksAndBadgesToAllCardsV37();
            }
            if (needsCeilingClamp) {
                window.clampCanvasTopPartnerBoundaryV42();
            }
        });

        activeTreeObserver.observe(container, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['style']
        });
    }

    // ========================================================================
    // 🌟 VK / VJ 모드별 독립 기간 동기화 및 기본 기수 적용 컨트롤러
    // ========================================================================
    function getHeaderDateInputPairV37() {
        var allInputs = Array.from(document.querySelectorAll('input'));
        var topCandidates = [];

        for (var i = 0; i < allInputs.length; i++) {
            var inp = allInputs[i];
            if (inp.type === 'hidden' ? true : (inp.type === 'checkbox' ? true : (inp.type === 'radio'))) continue;
            if (inp.closest('#bizNavModal') ? true : inp.closest('#bs-line-move-custom-modal-v43')) continue;

            var rect = inp.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) continue;
            if (rect.top < -5 ? true : (rect.top > 110)) continue;

            var ph = String(inp.getAttribute('placeholder') ? inp.getAttribute('placeholder') : '');
            var idStr = String(inp.id ? inp.id : '');
            var nameStr = String(inp.name ? inp.name : '');
            var combinedMeta = (ph + ' ' + idStr + ' ' + nameStr).toLowerCase();

            if (combinedMeta.indexOf('계보도') !== -1 ? true : (combinedMeta.indexOf('회원') !== -1 ? true : (combinedMeta.indexOf('member') !== -1))) {
                continue;
            }

            topCandidates.push({ el: inp, left: rect.left, meta: combinedMeta, val: String(inp.value ? inp.value : '').trim() });
        }

        if (topCandidates.length < 2) return null;
        topCandidates.sort(function(a, b) { return a.left - b.left; });

        var dateFormatted = topCandidates.filter(function(c) {
            return /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(c.val) ? true : (/^\d{4}$/.test(c.val) ? true : /^\d{8}$/.test(c.val));
        });
        if (dateFormatted.length >= 2) {
            return { startInput: dateFormatted[0].el, endInput: dateFormatted[1].el };
        }

        var metaMatched = topCandidates.filter(function(c) {
            return /date|start|end|from|to|period|시작|종료|기수|yyyy/i.test(c.meta);
        });
        if (metaMatched.length >= 2) {
            return { startInput: metaMatched[0].el, endInput: metaMatched[1].el };
        }

        return { startInput: topCandidates[0].el, endInput: topCandidates[1].el };
    }

    function normalizeUserDateTextV37(rawStr, referenceYearStr) {
        var s = String(rawStr ? rawStr : '').trim();
        if (!s) return '';
        var refYear = (referenceYearStr && /^\d{4}$/.test(referenceYearStr))
            ? referenceYearStr
            : ((detectActiveCanvasModeV37() === 'vj') ? '2027' : '2026');

        if (/^\d{4}$/.test(s)) {
            var mm = parseInt(s.substring(0, 2), 10);
            var dd = parseInt(s.substring(2, 4), 10);
            if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
                var maxD = getLastDayOfMonthV37(parseInt(refYear, 10), mm);
                if (dd > maxD) dd = maxD;
                return refYear + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
            }
        }
        return cleanDate(s);
    }

    function shiftHalfMonthPeriodV37(currStartStr, currEndStr, deltaHalfMonths) {
        var baseStr = cleanDate(currEndStr) ? cleanDate(currEndStr) : cleanDate(currStartStr);
        if (!baseStr) {
            var defP = getDefaultPeriodForModeV37(detectActiveCanvasModeV37());
            baseStr = defP.endDate;
        }
        var parts = baseStr.split('-');
        var y = parseInt(parts[0], 10);
        var m = parseInt(parts[1], 10);
        var d = parseInt(parts[2], 10);
        var halfIdx = (d <= 15) ? 0 : 1;

        var totalHalves = (y * 24) + ((m - 1) * 2) + halfIdx + deltaHalfMonths;
        var newY = Math.floor(totalHalves / 24);
        var rem = totalHalves % 24;
        if (rem < 0) { rem += 24; newY -= 1; }
        var newM = Math.floor(rem / 2) + 1;
        var newHalf = rem % 2;

        var mPadded = String(newM).padStart(2, '0');
        var newStart = newY + '-' + mPadded + '-' + (newHalf === 0 ? '01' : '16');
        var endDay = (newHalf === 0) ? '15' : String(getLastDayOfMonthV37(newY, newM)).padStart(2, '0');
        var newEnd = newY + '-' + mPadded + '-' + endDay;

        return { startDate: newStart, endDate: newEnd };
    }

    function setNativeInputValueSafelyV37(inpEl, newVal) {
        if (!inpEl ? true : !newVal) return;
        isProgrammaticDateUpdate = true;
        try {
            var nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
            if (nativeSetter && nativeSetter.set) {
                nativeSetter.set.call(inpEl, newVal);
            } else {
                inpEl.value = newVal;
            }
            inpEl.setAttribute('value', newVal);
            inpEl.dispatchEvent(new Event('input', { bubbles: true }));
            inpEl.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e) {
            inpEl.value = newVal;
        } finally {
            setTimeout(function() { isProgrammaticDateUpdate = false; }, 10);
        }
    }

    function syncHeaderPeriodForActiveModeV37(forceResetToDefault) {
        var activeMode = detectActiveCanvasModeV37();
        var pair = getHeaderDateInputPairV37();
        if (!pair) return;

        var modeChanged = (activeMode !== lastAppliedCanvasModeV37);
        if (!forceResetToDefault && !modeChanged) {
            if (activeMode === 'vj' && !userManuallyChangedPeriodV37.vj) {
                var freshDefVj = getDefaultPeriodForModeV37('vj');
                var storedVj = modePeriodStoreV37.vj;
                if (!storedVj ? true : (storedVj.startDate !== freshDefVj.startDate ? true : (storedVj.endDate !== freshDefVj.endDate))) {
                    modePeriodStoreV37.vj = freshDefVj;
                    window.applyTimeSlipPeriodChangeV37(freshDefVj.startDate, freshDefVj.endDate, false);
                }
            }
            return;
        }

        lastAppliedCanvasModeV37 = activeMode;

        var targetPeriod = (!forceResetToDefault && userManuallyChangedPeriodV37[activeMode] && modePeriodStoreV37[activeMode])
            ? modePeriodStoreV37[activeMode]
            : getDefaultPeriodForModeV37(activeMode);

        modePeriodStoreV37[activeMode] = targetPeriod;
        window.applyTimeSlipPeriodChangeV37(targetPeriod.startDate, targetPeriod.endDate, false);
    }

    window.applyTimeSlipPeriodChangeV37 = function(newStartDate, newEndDate, isManualUserAction) {
        var activeMode = detectActiveCanvasModeV37();
        var pair = getHeaderDateInputPairV37();
        var refYear = '';
        if (pair && pair.startInput && /^\d{4}-/.test(pair.startInput.value)) {
            refYear = pair.startInput.value.substring(0, 4);
        } else {
            refYear = (activeMode === 'vj') ? '2027' : '2026';
        }

        var normStart = normalizeUserDateTextV37(newStartDate, refYear);
        var normEnd = normalizeUserDateTextV37(newEndDate, normStart ? normStart.substring(0, 4) : refYear);

        if (normStart && !normEnd) {
            var sp = normStart.split('-');
            var isFH = parseInt(sp[2], 10) <= 15;
            normEnd = sp[0] + '-' + sp[1] + '-' + (isFH ? '15' : String(getLastDayOfMonthV37(parseInt(sp[0], 10), parseInt(sp[1], 10))).padStart(2, '0'));
        } else if (!normStart && normEnd) {
            var ep = normEnd.split('-');
            var isFH2 = parseInt(ep[2], 10) <= 15;
            normStart = ep[0] + '-' + ep[1] + '-' + (isFH2 ? '01' : '16');
        }

        if (pair && normStart && normEnd) {
            if (pair.startInput.value !== normStart) setNativeInputValueSafelyV37(pair.startInput, normStart);
            if (pair.endInput.value !== normEnd) setNativeInputValueSafelyV37(pair.endInput, normEnd);
        }

        var activeStart = normStart ? normStart : (pair ? cleanDate(pair.startInput.value) : '');
        var activeEnd = normEnd ? normEnd : (pair ? cleanDate(pair.endInput.value) : '');

        if (activeStart && activeEnd) {
            modePeriodStoreV37[activeMode] = { startDate: activeStart, endDate: activeEnd };
            if (isManualUserAction !== false) {
                userManuallyChangedPeriodV37[activeMode] = true;
            }
        }

        if (activeStart) {
            window.currentStartDate = activeStart;
            window.filterStartDate = activeStart;
            window.selectedStartDate = activeStart;
        }
        if (activeEnd) {
            window.currentEndDate = activeEnd;
            window.filterEndDate = activeEnd;
            window.selectedEndDate = activeEnd;
        }

        indexedPeriodKey = '';
        computedMetricsByNormMap.clear();
        lastDomBadgeRenderSig = '';

        window.renderTreeCardStatusBadgesV44(true);

        if (window.currentSelectedId) {
            if (typeof window.calculateLocalPerformance === 'function') {
                try { window.calculateLocalPerformance(window.currentSelectedId); } catch (e) {}
            } else if (typeof window.updatePerformanceTable === 'function') {
                try { window.updatePerformanceTable(window.currentSelectedId); } catch (e) {}
            }
            fastApplyCachedRanksAndBadgesToAllCardsV37();
        }

        var navModal = document.getElementById('bizNavModal');
        if (navModal && navModal.style.display !== 'none' && window.currentSelectedId) {
            window.openInstantNavigatorV37(window.currentSelectedId);
        }
    };

    function isHeaderPeriodNavButtonV37(targetEl) {
        if (!targetEl ? true : !targetEl.closest) return null;
        var btn = targetEl.closest('button, a, span[role="button"], div[role="button"]');
        if (!btn) return null;
        if (btn.closest('#bizNavModal') ? true : btn.closest('#bs-line-move-custom-modal-v43')) return null;
        var rect = btn.getBoundingClientRect();
        if (rect.top > 110) return null;

        var txt = String(btn.innerText ? btn.innerText : '').replace(/\s+/g, '');
        if (txt.indexOf('이전') !== -1 && (txt.indexOf('◀') !== -1 ? true : txt.length <= 5)) {
            return { btn: btn, dir: -1 };
        }
        if (txt.indexOf('다음') !== -1 && (txt.indexOf('▶') !== -1 ? true : txt.length <= 5)) {
            return { btn: btn, dir: 1 };
        }
        return null;
    }

    window.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' ? true : (e.keyCode === 27)) {
            var navModal = document.getElementById('bizNavModal');
            if (navModal && navModal.style.display !== 'none') {
                window.closeInstantNavigatorV37();
            }
            return;
        }
        if (e.key === 'Enter' ? true : (e.keyCode === 13)) {
            var pair = getHeaderDateInputPairV37();
            if (pair && (e.target === pair.startInput ? true : (e.target === pair.endInput))) {
                e.preventDefault();
                e.stopPropagation();
                window.applyTimeSlipPeriodChangeV37(pair.startInput.value, pair.endInput.value, true);
            }
        }
    }, true);

    window.addEventListener('change', function(e) {
        if (isProgrammaticDateUpdate) return;
        var t = e.target;
        if (!t) return;

        var pair = getHeaderDateInputPairV37();
        if (pair && (t === pair.startInput ? true : (t === pair.endInput))) {
            window.applyTimeSlipPeriodChangeV37(pair.startInput.value, pair.endInput.value, true);
            return;
        }

        if (t.tagName === 'SELECT') {
            var rect = t.getBoundingClientRect();
            if (rect.top >= 0 && rect.top <= 110) {
                var opt = t.options && t.selectedIndex >= 0 ? t.options[t.selectedIndex] : null;
                var optVal = opt ? String(opt.value ? opt.value : '') : '';
                var optTxt = opt ? String(opt.text ? opt.text : '') : '';

                setTimeout(function() {
                    var pNow = getHeaderDateInputPairV37();
                    var activeMode = detectActiveCanvasModeV37();

                    var rangeMatches = (optVal + ' ' + optTxt).match(/\d{4}-\d{2}-\d{2}/g);
                    if (rangeMatches && rangeMatches.length >= 2) {
                        window.applyTimeSlipPeriodChangeV37(rangeMatches[0], rangeMatches[1], true);
                        return;
                    }

                    if (optTxt.indexOf('이번') !== -1) {
                        userManuallyChangedPeriodV37[activeMode] = false;
                        var defP = getDefaultPeriodForModeV37(activeMode);
                        window.applyTimeSlipPeriodChangeV37(defP.startDate, defP.endDate, false);
                    } else if (optTxt.indexOf('지난') !== -1 ? true : (optTxt.indexOf('전월') !== -1 ? true : (optTxt.indexOf('이전') !== -1))) {
                        var curModeStore = modePeriodStoreV37[activeMode] ? modePeriodStoreV37[activeMode] : getDefaultPeriodForModeV37(activeMode);
                        var shifted = shiftHalfMonthPeriodV37(curModeStore.startDate, curModeStore.endDate, -1);
                        window.applyTimeSlipPeriodChangeV37(shifted.startDate, shifted.endDate, true);
                    } else if (pNow) {
                        window.applyTimeSlipPeriodChangeV37(pNow.startInput.value, pNow.endInput.value, true);
                    }
                }, 25);
            }
        }
    }, true);

    // ========================================================================
    // [43] 파트너 라인 이동 다크 테마 모달창 (window.prompt 가로채기)
    // ========================================================================
    function saveMovedPartnerFocusState(movedId, sponsorId) {
        if (!movedId) return;
        try {
            localStorage.setItem(MOVED_STATE_KEY, JSON.stringify({
                movedId: String(movedId).trim().toUpperCase(),
                sponsorId: sponsorId ? String(sponsorId).trim().toUpperCase() : '',
                timestamp: Date.now()
            }));
        } catch (e) {}
    }

    window.focusAndCenterOnMovedPartnerV43 = function(movedId) {
        if (!movedId) return;
        var targetId = String(movedId).trim().toUpperCase();
        window.currentSelectedId = targetId;
        if (typeof window.executeNodeSingleClick === 'function') {
            try { window.executeNodeSingleClick(targetId); } catch (e) {}
        }
        var cards = Array.from(document.querySelectorAll('.node-card'));
        var cardEl = cards.find(function(c) { return extractMemberIdFromCardEl(c) === targetId; });
        if (!cardEl) return;

        document.querySelectorAll('.node-card.selected, .node-card.active').forEach(function(el) {
            if (el !== cardEl) el.classList.remove('selected', 'active');
        });
        cardEl.classList.add('selected');

        var cardRect = cardEl.getBoundingClientRect();
        var ctx = getCanvasViewportAndLayer(cardEl);
        if (ctx && ctx.layer && ctx.viewport) {
            var vpRect = ctx.viewport.getBoundingClientRect();
            var shiftX = (vpRect.left + vpRect.width / 2) - (cardRect.left + cardRect.width / 2);
            var shiftY = (vpRect.top + vpRect.height * 0.38) - (cardRect.top + cardRect.height / 2);
            var match = window.getComputedStyle(ctx.layer).transform.match(/matrix\(([^)]+)\)/);
            if (match && match[1]) {
                var parts = match[1].split(',').map(function(v) { return parseFloat(v.trim()); });
                if (parts.length >= 6) {
                    var newTx = Math.round((parts[4] + shiftX) * 100) / 100;
                    var newTy = Math.round((parts[5] + shiftY) * 100) / 100;
                    if (typeof window.panX === 'number') window.panX = newTx;
                    if (typeof window.panY === 'number') window.panY = newTy;
                    ctx.layer.style.transform = 'translate(' + newTx + 'px, ' + newTy + 'px) scale(' + parts[0] + ')';
                    window.clampCanvasTopPartnerBoundaryV42();
                }
            }
        }
    };

    window.addEventListener('drop', function(e) {
        var cardEl = e.target && e.target.closest ? e.target.closest('.node-card, .empty-slot, [data-member-id]') : e.target;
        lastInteractionContext = {
            type: 'drop',
            target: cardEl ? cardEl : e.target,
            dataTransfer: e.dataTransfer,
            draggedMemberId: window.draggedMemberId,
            currentDraggedId: window.currentDraggedId,
            draggingNodeId: window.draggingNodeId
        };
    }, true);

    function replayLastInteraction(movedId, sponsorId) {
        if (!lastInteractionContext ? true : !lastInteractionContext.target) return;
        if (movedId) saveMovedPartnerFocusState(movedId, sponsorId);
        if (lastInteractionContext.draggedMemberId !== undefined) window.draggedMemberId = lastInteractionContext.draggedMemberId;
        if (lastInteractionContext.currentDraggedId !== undefined) window.currentDraggedId = lastInteractionContext.currentDraggedId;
        if (lastInteractionContext.draggingNodeId !== undefined) window.draggingNodeId = lastInteractionContext.draggingNodeId;

        if (lastInteractionContext.type === 'drop') {
            try {
                var replayDrop = new CustomEvent('drop', { bubbles: true, cancelable: true });
                if (lastInteractionContext.dataTransfer) {
                    Object.defineProperty(replayDrop, 'dataTransfer', { value: lastInteractionContext.dataTransfer });
                }
                lastInteractionContext.target.dispatchEvent(replayDrop);
            } catch (err) {}
        }
        indexedSalesCount = -1;
        periodRankByNormMap.clear();
        cachedBadgeHtmlByPeriodAndNormMap.clear();
        if (movedId) {
            setTimeout(function() { window.focusAndCenterOnMovedPartnerV43(movedId); }, 120);
        }
    }

    window.openLineSelectPromptModalV43 = function(questionText, defaultVal, onSelectCallback) {
        var existing = document.getElementById('bs-line-move-custom-modal-v43');
        if (existing) existing.remove();

        var msg = String(questionText ? questionText : '').trim();
        var idMatches = msg.match(/V[KJ]-\d+/gi);
        var sourceId = (idMatches && idMatches.length >= 1) ? idMatches[0].toUpperCase() : '';
        var targetSponsorId = (idMatches && idMatches.length >= 2) ? idMatches[1].toUpperCase() : '';
        var selectedLine = 'A';

        var overlay = document.createElement('div');
        overlay.id = 'bs-line-move-custom-modal-v43';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(2px); z-index:2147483647; display:flex; align-items:center; justify-content:center; padding:16px;';
        overlay.innerHTML = [
            '<div style="width:450px; max-width:95vw; background:#111827; border:1.5px solid #3b82f6; border-radius:12px; box-shadow:0 25px 60px rgba(0,0,0,0.9); overflow:hidden;">',
            '  <div style="height:44px; background:#1e293b; border-bottom:1px solid #334155; display:flex; align-items:center; justify-content:space-between; padding:0 16px; color:#f8fafc; font-size:13.5px; font-weight:800;">',
            '    <span>🔀 파트너 산하 라인 이동 배치</span>',
            '    <button type="button" id="bs-line-x-v37" style="background:transparent;border:none;color:#94a3b8;font-size:15px;cursor:pointer;">✕</button>',
            '  </div>',
            '  <div style="padding:16px 18px;">',
            '    <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:12px; margin-bottom:14px; color:#e2e8f0; font-size:13px; text-align:center; font-weight:700;">' + msg + '</div>',
            '    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">',
            '      <button type="button" id="bs-btn-line-a-v37" style="padding:12px; border-radius:8px; border:2px solid #60a5fa; background:rgba(37,99,235,0.28); color:#fff; font-weight:800; cursor:pointer;">👈 A 라인 (좌측)</button>',
            '      <button type="button" id="bs-btn-line-b-v37" style="padding:12px; border-radius:8px; border:1px solid #334155; background:#1e293b; color:#94a3b8; font-weight:800; cursor:pointer;">👉 B 라인 (우측)</button>',
            '    </div>',
            '  </div>',
            '  <div style="display:flex; justify-content:flex-end; gap:8px; padding:10px 18px 14px; background:#0f172a; border-top:1px solid #1e293b;">',
            '    <button type="button" id="bs-line-cancel-v37" style="padding:8px 16px; background:#334155; border:1px solid #475569; color:#e2e8f0; border-radius:6px; font-size:12.5px; font-weight:700; cursor:pointer;">취소</button>',
            '    <button type="button" id="bs-line-ok-v37" style="padding:8px 18px; background:#2563eb; border:1px solid #60a5fa; color:#fff; border-radius:6px; font-size:12.5px; font-weight:800; cursor:pointer;">이동 실행</button>',
            '  </div>',
            '</div>'
        ].join('');
        document.body.appendChild(overlay);

        var btnA = document.getElementById('bs-btn-line-a-v37');
        var btnB = document.getElementById('bs-btn-line-b-v37');
        btnA.onclick = function() {
            selectedLine = 'A';
            btnA.style.border = '2px solid #60a5fa'; btnA.style.background = 'rgba(37,99,235,0.28)'; btnA.style.color = '#fff';
            btnB.style.border = '1px solid #334155'; btnB.style.background = '#1e293b'; btnB.style.color = '#94a3b8';
        };
        btnB.onclick = function() {
            selectedLine = 'B';
            btnB.style.border = '2px solid #34d399'; btnB.style.background = 'rgba(16,185,129,0.25)'; btnB.style.color = '#fff';
            btnA.style.border = '1px solid #334155'; btnA.style.background = '#1e293b'; btnA.style.color = '#94a3b8';
        };
        function close(val) {
            overlay.remove();
            if (onSelectCallback) onSelectCallback(val, sourceId, targetSponsorId);
        }
        document.getElementById('bs-line-ok-v37').onclick = function() { close(selectedLine); };
        document.getElementById('bs-line-cancel-v37').onclick = function() { close(null); };
        document.getElementById('bs-line-x-v37').onclick = function() { close(null); };
    };

    var origPrompt = window.prompt;
    if (typeof origPrompt === 'function' && !origPrompt._v37Wrapped) {
        var wrappedPrompt = function(message, defaultVal) {
            var msgStr = String(message ? message : '').trim();
            if (msgStr.indexOf('이동') === -1 && msgStr.indexOf('라인') === -1) {
                return origPrompt.apply(this, arguments);
            }
            if (pendingPromptAnswer !== null && pendingPromptQuestion === msgStr) {
                var ans = pendingPromptAnswer;
                pendingPromptAnswer = null;
                pendingPromptQuestion = '';
                return ans;
            }
            window.openLineSelectPromptModalV43(msgStr, defaultVal, function(chosenLine, movedId, sponsorId) {
                if (!chosenLine) return;
                pendingPromptQuestion = msgStr;
                pendingPromptAnswer = chosenLine;
                setTimeout(function() { pendingPromptAnswer = null; pendingPromptQuestion = ''; }, 1500);
                replayLastInteraction(movedId, sponsorId);
            });
            return null;
        };
        wrappedPrompt._v37Wrapped = true;
        window.prompt = wrappedPrompt;
    }

    // ========================================================================
    // 🌟 다단계 하위 라인(A/B) 완전 추적 & 시점별 직급·누적 PV 정밀 산출
    // ========================================================================
    function getActiveHeaderPeriodKeysV44() {
        var activeMode = detectActiveCanvasModeV37();
        var endD = '';
        var startD = '';

        if (modePeriodStoreV37[activeMode]) {
            startD = modePeriodStoreV37[activeMode].startDate;
            endD = modePeriodStoreV37[activeMode].endDate;
        } else {
            var pair = getHeaderDateInputPairV37();
            if (pair) {
                var refY = (activeMode === 'vj') ? '2027' : '2026';
                startD = normalizeUserDateTextV37(pair.startInput.value, refY);
                endD = normalizeUserDateTextV37(pair.endInput.value, startD ? startD.substring(0, 4) : refY);
            }
            if (!endD) {
                var defP = getDefaultPeriodForModeV37(activeMode);
                startD = defP.startDate;
                endD = defP.endDate;
            }
        }

        var parts = endD.split('-');
        var y = parts[0];
        var m = parts[1];
        var dNum = parseInt(parts[2], 10);
        var isFirstHalf = (dNum <= 15);
        return {
            sortKeyNum: y + '-' + m + '-' + (isFirstHalf ? '1' : '2'),
            periodLabel: m + '-' + (isFirstHalf ? '전' : '후'),
            startDate: startD ? startD : (y + '-' + m + '-' + (isFirstHalf ? '01' : '16')),
            endDate: endD
        };
    }

    function buildContinuousKeysUpToTarget(minKey, targetKey) {
        if (minKey > targetKey) return [targetKey];
        var p1 = String(minKey).split('-');
        var p2 = String(targetKey).split('-');
        if (p1.length < 3 ? true : p2.length < 3) return [targetKey];
        var y = parseInt(p1[0], 10);
        var m = parseInt(p1[1], 10);
        var h = parseInt(p1[2], 10);
        var endY = parseInt(p2[0], 10);
        var endM = parseInt(p2[1], 10);
        var endH = parseInt(p2[2], 10);
        var list = [];
        var guard = 0;
        while (guard++ < 240) {
            list.push(y + '-' + String(m).padStart(2, '0') + '-' + (h === 1 ? '1' : '2'));
            if (y === endY && m === endM && h === endH) break;
            if (y > endY ? true : (y === endY && m > endM)) break;
            if (h === 1) { h = 2; } else { h = 1; m++; if (m > 12) { m = 1; y++; } }
        }
        return list;
    }

    function formatShortKorPeriodLabel(sortKey) {
        var parts = String(sortKey).split('-');
        if (parts.length < 3) return sortKey;
        var mNum = parseInt(parts[1], 10);
        var halfIdx = parts[2] === '1' ? '1기' : '2기';
        var halfKor = parts[2] === '1' ? '전' : '후';
        return mNum + '월 ' + halfIdx + '(' + parts[1] + '-' + halfKor + ')';
    }

    function setBinarySlotChildV37(parentNorm, childNorm, side) {
        if (!parentNorm ? true : (!childNorm ? true : (parentNorm === childNorm))) return;
        var slot = binaryChildrenByParentNormMap.get(parentNorm);
        if (!slot) {
            slot = { leftNorm: '', rightNorm: '' };
            binaryChildrenByParentNormMap.set(parentNorm, slot);
        }
        if (side === 'A' ? true : (side === 'L')) {
            if (!slot.leftNorm) slot.leftNorm = childNorm;
            else if (!slot.rightNorm && slot.leftNorm !== childNorm) slot.rightNorm = childNorm;
        } else if (side === 'B' ? true : (side === 'R')) {
            if (!slot.rightNorm) slot.rightNorm = childNorm;
            else if (!slot.leftNorm && slot.rightNorm !== childNorm) slot.leftNorm = childNorm;
        } else {
            if (!slot.leftNorm) slot.leftNorm = childNorm;
            else if (!slot.rightNorm && slot.leftNorm !== childNorm) slot.rightNorm = childNorm;
        }
    }

    function reconstructBinarySlotsFromDOMGeometryV37() {
        var cards = Array.from(document.querySelectorAll('.node-card'));
        if (cards.length < 2) return;

        var items = [];
        for (var i = 0; i < cards.length; i++) {
            var card = cards[i];
            if (card.offsetParent === null) continue;
            var id = extractMemberIdFromCardEl(card);
            if (!id) continue;
            var rect = card.getBoundingClientRect();
            if (rect.width === 0) continue;
            items.push({
                id: id,
                norm: normNumStr(id),
                cx: rect.left + rect.width / 2,
                cy: rect.top + (rect.height > 0 ? rect.height / 2 : 50),
                w: rect.width,
                h: rect.height > 20 ? rect.height : 100
            });
        }

        if (items.length < 2) return;
        items.sort(function(a, b) { return a.cy - b.cy; });

        var levels = [];
        var rowTolerance = items[0].h * 0.55;

        for (var j = 0; j < items.length; j++) {
            var it = items[j];
            var lastLvl = levels.length > 0 ? levels[levels.length - 1] : null;
            if (!lastLvl ? true : (Math.abs(it.cy - lastLvl.avgY) > rowTolerance)) {
                levels.push({ avgY: it.cy, nodes: [it] });
            } else {
                lastLvl.nodes.push(it);
            }
        }

        for (var lv = 0; lv < levels.length; lv++) {
            levels[lv].nodes.sort(function(a, b) { return a.cx - b.cx; });
        }

        for (var l = 1; l < levels.length; l++) {
            var parents = levels[l - 1].nodes;
            var children = levels[l].nodes;

            var pairs = [];
            for (var pIdx = 0; pIdx < parents.length; pIdx++) {
                var p = parents[pIdx];
                var leftBound = (pIdx > 0) ? ((parents[pIdx - 1].cx + p.cx) / 2 - p.w * 0.35) : -Infinity;
                var rightBound = (pIdx < parents.length - 1) ? ((p.cx + parents[pIdx + 1].cx) / 2 + p.w * 0.35) : Infinity;

                for (var cIdx = 0; cIdx < children.length; cIdx++) {
                    var c = children[cIdx];
                    if (c.cx < leftBound ? true : (c.cx > rightBound)) continue;
                    var dx = Math.abs(c.cx - p.cx);
                    var side = (c.cx <= p.cx + 2) ? 'A' : 'B';
                    pairs.push({
                        pNorm: p.norm,
                        cNorm: c.norm,
                        side: side,
                        dx: dx
                    });
                }
            }

            pairs.sort(function(a, b) { return a.dx - b.dx; });

            var assignedChildren = new Set();
            var parentLeftTaken = new Set();
            var parentRightTaken = new Set();

            for (var k = 0; k < pairs.length; k++) {
                var pr = pairs[k];
                if (assignedChildren.has(pr.cNorm)) continue;
                if (pr.side === 'A' && !parentLeftTaken.has(pr.pNorm)) {
                    parentLeftTaken.add(pr.pNorm);
                    assignedChildren.add(pr.cNorm);
                    setBinarySlotChildV37(pr.pNorm, pr.cNorm, 'A');
                } else if (pr.side === 'B' && !parentRightTaken.has(pr.pNorm)) {
                    parentRightTaken.add(pr.pNorm);
                    assignedChildren.add(pr.cNorm);
                    setBinarySlotChildV37(pr.pNorm, pr.cNorm, 'B');
                }
            }

            for (var cIdx2 = 0; cIdx2 < children.length; cIdx2++) {
                var remChild = children[cIdx2];
                if (assignedChildren.has(remChild.norm)) continue;

                var bestP = null;
                var bestSlotSide = '';
                var minDist = Infinity;

                for (var pIdx2 = 0; pIdx2 < parents.length; pIdx2++) {
                    var candP = parents[pIdx2];
                    var hasL = parentLeftTaken.has(candP.norm);
                    var hasR = parentRightTaken.has(candP.norm);
                    if (hasL && hasR) continue;

                    var d = Math.abs(remChild.cx - candP.cx);
                    if (d < minDist) {
                        minDist = d;
                        bestP = candP;
                        if (!hasL && !hasR) {
                            bestSlotSide = (remChild.cx <= candP.cx) ? 'A' : 'B';
                        } else if (!hasL) {
                            bestSlotSide = 'A';
                        } else {
                            bestSlotSide = 'B';
                        }
                    }
                }

                if (bestP && bestSlotSide) {
                    assignedChildren.add(remChild.norm);
                    if (bestSlotSide === 'A') parentLeftTaken.add(bestP.norm);
                    else parentRightTaken.add(bestP.norm);
                    setBinarySlotChildV37(bestP.norm, remChild.norm, bestSlotSide);
                }
            }
        }
    }

    function ensureGlobalSalesAndTreeIndexedV37() {
        var activeMode = detectActiveCanvasModeV37();
        var allSales = getAllActiveSalesArray();
        var domCards = document.querySelectorAll('.node-card');
        var domCardCount = domCards ? domCards.length : 0;
        var firstCardId = (domCardCount > 0) ? extractMemberIdFromCardEl(domCards[0]) : '';
        var pKeys = getActiveHeaderPeriodKeysV44();

        if (
            allSales.length === indexedSalesCount &&
            domCardCount === indexedDomCardCount &&
            firstCardId === indexedFirstCardId &&
            pKeys.endDate === indexedPeriodKey &&
            activeMode === indexedMode &&
            binaryChildrenByParentNormMap.size > 0
        ) {
            return;
        }

        indexedSalesCount = allSales.length;
        indexedDomCardCount = domCardCount;
        indexedFirstCardId = firstCardId;
        indexedPeriodKey = pKeys.endDate;
        indexedMode = activeMode;

        salesByMemberNormMap.clear();
        memberNodeByNormMap.clear();
        memberNormByNameMap.clear();
        binaryChildrenByParentNormMap.clear();
        sublineSetsByNormMap.clear();
        computedMetricsByNormMap.clear();
        lastDomBadgeRenderSig = '';

        function recordInitialRawRankOnce(nId, rawRankVal) {
            if (!nId ? true : initialRawRankByNormMap.has(nId)) return;
            var rUp = String(rawRankVal ? rawRankVal : 'GUEST').trim().toUpperCase();
            if (KNOWN_RANKS.indexOf(rUp) !== -1) {
                initialRawRankByNormMap.set(nId, rUp);
            }
        }

        function indexTreeNodes(node, parentNorm, branchSide) {
            if (!node) return;
            var rawNodeId = String(node.id ? node.id : (node.member_id ? node.member_id : (node.memberId ? node.memberId : ''))).trim();
            var nId = normNumStr(rawNodeId);
            if (nId && isEntryMatchingCurrentMode(rawNodeId)) {
                memberNodeByNormMap.set(nId, node);
                recordInitialRawRankOnce(nId, node.initial_rank ? node.initial_rank : (node.base_rank ? node.base_rank : (node.rank ? node.rank : node.rank_name)));
                if (node.name) {
                    memberNormByNameMap.set(String(node.name).trim(), nId);
                }
                if (parentNorm && parentNorm !== nId && branchSide) {
                    setBinarySlotChildV37(parentNorm, nId, branchSide);
                }
            }
            if (node.left) indexTreeNodes(node.left, nId, 'A');
            if (node.right) indexTreeNodes(node.right, nId, 'B');
            if (Array.isArray(node.children)) {
                for (var i = 0; i < node.children.length; i++) {
                    var ch = node.children[i];
                    var pos = String(ch && (ch.position ? ch.position : (ch.line ? ch.line : (ch.direction ? ch.direction : '')))).toUpperCase();
                    var side = (pos === 'A' ? true : (pos === 'L' ? true : (pos === 'LEFT' ? true : (pos === '1' ? true : (pos === '' && i === 0))))) ? 'A' : 'B';
                    indexTreeNodes(ch, nId, side);
                }
            }
        }

        if (activeMode === 'vj' && window.vjTreeData) indexTreeNodes(window.vjTreeData, '', '');
        if (window.treeData) indexTreeNodes(window.treeData, '', '');

        var flatSources = [window.flatMembersData, window.vjFlatMembersData, window.membersData];
        for (var fs = 0; fs < flatSources.length; fs++) {
            var flatArr = flatSources[fs];
            if (!Array.isArray(flatArr)) continue;
            for (var j = 0; j < flatArr.length; j++) {
                var fm = flatArr[j];
                if (!fm) continue;
                var rawId = String(fm.id ? fm.id : (fm.member_id ? fm.member_id : (fm.memberId ? fm.memberId : ''))).trim();
                if (!isEntryMatchingCurrentMode(rawId)) continue;
                var fNorm = normNumStr(rawId);
                if (!fNorm) continue;
                recordInitialRawRankOnce(fNorm, fm.initial_rank ? fm.initial_rank : (fm.base_rank ? fm.base_rank : (fm.rank ? fm.rank : fm.rank_name)));
                if (!memberNodeByNormMap.has(fNorm)) {
                    memberNodeByNormMap.set(fNorm, fm);
                }
                if (fm.name) {
                    memberNormByNameMap.set(String(fm.name).trim(), fNorm);
                }
            }
        }

        for (var dIdx = 0; dIdx < domCardCount; dIdx++) {
            var card = domCards[dIdx];
            var cId = extractMemberIdFromCardEl(card);
            if (!cId) continue;
            var cNorm = normNumStr(cId);
            var cName = extractMemberNameFromCardEl(card, cId);
            if (cName) {
                memberNormByNameMap.set(cName, cNorm);
            }
            if (typeof window.findMemberNode === 'function') {
                try {
                    var realNode = window.findMemberNode(cId);
                    if (realNode) {
                        indexTreeNodes(realNode, '', '');
                    }
                } catch (e) {}
            }
            var domRank = extractRankFromCardDOM(card, 'GUEST');
            recordInitialRawRankOnce(cNorm, domRank);
            if (!memberNodeByNormMap.has(cNorm)) {
                memberNodeByNormMap.set(cNorm, { id: cId, member_id: cId, name: cName, rank: domRank });
            }
        }

        reconstructBinarySlotsFromDOMGeometryV37();

        for (var sIdx = 0; sIdx < allSales.length; sIdx++) {
            var s = allSales[sIdx];
            if (!s) continue;
            var rawMid = String(s.member_id ? s.member_id : (s.memberId ? s.memberId : (s.id ? s.id : ''))).trim();
            var sNorm = '';
            if (rawMid && /v[kj]-?\d+/i.test(rawMid)) {
                if (!isEntryMatchingCurrentMode(rawMid)) continue;
                sNorm = normNumStr(rawMid);
            } else if (rawMid && /^\d+$/.test(rawMid)) {
                sNorm = normNumStr(rawMid);
            } else {
                var rawName = String(s.member_name ? s.member_name : (s.memberName ? s.memberName : (s.name ? s.name : rawMid))).trim();
                if (rawName && memberNormByNameMap.has(rawName)) {
                    sNorm = memberNormByNameMap.get(rawName);
                }
            }
            if (!sNorm) continue;

            var dStr = cleanDate(s.transaction_date ? s.transaction_date : (s.sales_date ? s.sales_date : (s.buy_date ? s.buy_date : s.date)));
            if (!dStr) continue;

            var pvVal = parseNum(s.pv !== undefined ? s.pv : s.sales_pv);
            var cvVal = parseNum(s.cv !== undefined ? s.cv : s.sales_cv);
            var dp = dStr.split('-');
            var sk = dp[0] + '-' + dp[1] + '-' + (parseInt(dp[2], 10) <= 15 ? '1' : '2');

            var list = salesByMemberNormMap.get(sNorm);
            if (!list) {
                list = [];
                salesByMemberNormMap.set(sNorm, list);
            }
            list.push({ dStr: dStr, sk: sk, pv: pvVal, cv: cvVal });
        }
    }

    function getSublineSetsFastV37(mNorm, cleanId) {
        if (sublineSetsByNormMap.has(mNorm)) return sublineSetsByNormMap.get(mNorm);

        var setA = new Set();
        var setB = new Set();

        function collectSubtreeNorms(startNorm, outSet) {
            if (!startNorm) return;
            var queue = [startNorm];
            while (queue.length > 0) {
                var currNorm = queue.shift();
                if (!currNorm ? true : outSet.has(currNorm)) continue;
                outSet.add(currNorm);

                var slot = binaryChildrenByParentNormMap.get(currNorm);
                if (slot) {
                    if (slot.leftNorm && !outSet.has(slot.leftNorm)) queue.push(slot.leftNorm);
                    if (slot.rightNorm && !outSet.has(slot.rightNorm)) queue.push(slot.rightNorm);
                }

                var nodeObj = memberNodeByNormMap.get(currNorm);
                if (nodeObj) {
                    if (nodeObj.left) {
                        var ln = normNumStr(nodeObj.left.id ? nodeObj.left.id : nodeObj.left);
                        if (ln && !outSet.has(ln)) queue.push(ln);
                    }
                    if (nodeObj.right) {
                        var rn = normNumStr(nodeObj.right.id ? nodeObj.right.id : nodeObj.right);
                        if (rn && !outSet.has(rn)) queue.push(rn);
                    }
                    if (Array.isArray(nodeObj.children)) {
                        for (var c = 0; c < nodeObj.children.length; c++) {
                            var cn = normNumStr(nodeObj.children[c].id ? nodeObj.children[c].id : nodeObj.children[c]);
                            if (cn && !outSet.has(cn)) queue.push(cn);
                        }
                    }
                }
            }
        }

        var liveNode = (cleanId && typeof window.findMemberNode === 'function') ? window.findMemberNode(cleanId) : null;
        if (!liveNode) liveNode = memberNodeByNormMap.get(mNorm);

        if (liveNode) {
            if (liveNode.left) collectSubtreeNorms(normNumStr(liveNode.left.id ? liveNode.left.id : liveNode.left), setA);
            if (liveNode.right) collectSubtreeNorms(normNumStr(liveNode.right.id ? liveNode.right.id : liveNode.right), setB);
        }

        if (liveNode && typeof window.getSublinePartnerSets === 'function') {
            try {
                var sub = window.getSublinePartnerSets(liveNode);
                if (sub && sub.setA && sub.setB) {
                    sub.setA.forEach(function(id) { setA.add(normNumStr(id)); });
                    sub.setB.forEach(function(id) { setB.add(normNumStr(id)); });
                }
            } catch (e) {}
        }

        var rootSlot = binaryChildrenByParentNormMap.get(mNorm);
        if (rootSlot) {
            if (rootSlot.leftNorm && !setB.has(rootSlot.leftNorm)) collectSubtreeNorms(rootSlot.leftNorm, setA);
            if (rootSlot.rightNorm && !setA.has(rootSlot.rightNorm)) collectSubtreeNorms(rootSlot.rightNorm, setB);
        }

        setA.delete(mNorm);
        setB.delete(mNorm);

        var pair = { setA: setA, setB: setB };
        if (setA.size > 0 ? true : (setB.size > 0)) {
            sublineSetsByNormMap.set(mNorm, pair);
        }
        return pair;
    }

    function lookupBonusMapForMemberV37(memberId, mNorm) {
        if (!(window.lastAllMembersTeamBonusMap instanceof Map)) return null;
        var map = window.lastAllMembersTeamBonusMap;
        var rawUp = String(memberId ? memberId : '').trim().toUpperCase();
        var rawLow = rawUp.toLowerCase();
        var numOnly = rawLow.replace(/^v[kj]-?0*/, '');
        var padded3 = numOnly.padStart(3, '0');

        var candidateKeys = [
            rawUp, rawLow, mNorm, numOnly, padded3,
            'vj-' + padded3, 'VJ-' + padded3, 'vk-' + numOnly, 'VK-' + numOnly
        ];
        for (var i = 0; i < candidateKeys.length; i++) {
            var k = candidateKeys[i];
            if (k && map.has(k)) return map.get(k);
        }
        return null;
    }

    function computeHistoricalRankAtPeriodV37(mNorm, cleanId, selfAccPVAtPeriod, maxRecent4MinorPVAtPeriod, accMinorPVAtPeriod, bonusBucketAtPeriod) {
        var histRankFromMap = (bonusBucketAtPeriod && bonusBucketAtPeriod.historicalRank)
            ? String(bonusBucketAtPeriod.historicalRank).trim().toUpperCase()
            : '';

        var allSelfSalesEver = salesByMemberNormMap.get(mNorm) ? salesByMemberNormMap.get(mNorm) : [];
        var totalEverSelfPV = 0;
        for (var i = 0; i < allSelfSalesEver.length; i++) {
            totalEverSelfPV += allSelfSalesEver[i].pv;
        }

        var initialRaw = initialRawRankByNormMap.get(mNorm) ? initialRawRankByNormMap.get(mNorm) : 'GUEST';
        var initialRawLvl = RANK_LEVEL_MAP[initialRaw] ? RANK_LEVEL_MAP[initialRaw] : 1;

        var startLevel = 1;
        if (totalEverSelfPV === 0 && initialRawLvl >= 2) {
            startLevel = Math.min(3, initialRawLvl);
        } else if (selfAccPVAtPeriod === 0 && totalEverSelfPV > 0) {
            startLevel = 1;
        }

        var effLevel = startLevel;

        if (selfAccPVAtPeriod >= 700000 && effLevel < 3) {
            effLevel = 3;
        } else if (selfAccPVAtPeriod >= 100000 && effLevel < 2) {
            effLevel = 2;
        }

        if (initialRawLvl >= 3 && selfAccPVAtPeriod > 0 && effLevel < 3) {
            effLevel = 3;
        }

        if (effLevel >= 3) {
            if (maxRecent4MinorPVAtPeriod >= 2100000 && effLevel < 4) effLevel = 4;
            if (maxRecent4MinorPVAtPeriod >= 14000000 && effLevel < 5) effLevel = 5;

            if (accMinorPVAtPeriod >= 100000000 && effLevel < 6) effLevel = 6;
            if (accMinorPVAtPeriod >= 250000000 && effLevel < 7) effLevel = 7;
            if (accMinorPVAtPeriod >= 500000000 && effLevel < 8) effLevel = 8;
            if (accMinorPVAtPeriod >= 1000000000 && effLevel < 9) effLevel = 9;
            if (accMinorPVAtPeriod >= 2000000000 && effLevel < 10) effLevel = 10;
        }

        if (histRankFromMap && RANK_LEVEL_MAP[histRankFromMap]) {
            var mapHistLvl = RANK_LEVEL_MAP[histRankFromMap];
            if (mapHistLvl <= 3 && mapHistLvl > effLevel && selfAccPVAtPeriod > 0) {
                effLevel = mapHistLvl;
            } else if (mapHistLvl >= 4 && maxRecent4MinorPVAtPeriod >= 2100000 && mapHistLvl > effLevel) {
                effLevel = mapHistLvl;
            }
        }

        var subSets = getSublineSetsFastV37(mNorm, cleanId);
        if (subSets.setA.size === 0 && subSets.setB.size === 0 && initialRawLvl >= 4) {
            effLevel = initialRawLvl;
        }

        return LEVEL_TO_RANK_NAME[effLevel] ? LEVEL_TO_RANK_NAME[effLevel] : 'GUEST';
    }

    function syncInMemoryNodeRankV37(cleanId, mNorm, effectiveRank) {
        var mNode = memberNodeByNormMap.get(mNorm);
        if (mNode) {
            mNode.rank = effectiveRank;
            mNode.rank_name = effectiveRank;
        }
        if (typeof window.findMemberNode === 'function') {
            try {
                var origTreeNode = window.findMemberNode(cleanId);
                if (origTreeNode) {
                    origTreeNode.rank = effectiveRank;
                    origTreeNode.rank_name = effectiveRank;
                }
            } catch (e) {}
        }
        var flatArrays = [window.flatMembersData, window.vjFlatMembersData, window.membersData];
        for (var fa = 0; fa < flatArrays.length; fa++) {
            var arr = flatArrays[fa];
            if (!Array.isArray(arr)) continue;
            for (var f = 0; f < arr.length; f++) {
                var fmItem = arr[f];
                if (fmItem && normNumStr(fmItem.id ? fmItem.id : fmItem.member_id) === mNorm) {
                    fmItem.rank = effectiveRank;
                    fmItem.rank_name = effectiveRank;
                }
            }
        }
    }

    function getFastComputedMemberMetricsV37(memberId, optCardEl) {
        ensureGlobalSalesAndTreeIndexedV37();
        var cleanId = String(memberId ? memberId : '').trim().toUpperCase();
        var mNorm = normNumStr(cleanId);
        if (!mNorm) return null;

        var pKeys = getActiveHeaderPeriodKeysV44();

        if (computedMetricsByNormMap.has(mNorm)) {
            var cached = computedMetricsByNormMap.get(mNorm);
            if (cached.effectiveRank) {
                syncInMemoryNodeRankV37(cleanId, mNorm, cached.effectiveRank);
                if (optCardEl) {
                    enforceCardDOMRankTitleV37(optCardEl, mNorm, cached.effectiveRank, pKeys.sortKeyNum);
                }
            }
            return cached;
        }

        var selfSales = salesByMemberNormMap.get(mNorm) ? salesByMemberNormMap.get(mNorm) : [];
        var selfAccPV = 0;
        var selfTermCV = 0;
        var lastSaleDate = '-';

        for (var i = 0; i < selfSales.length; i++) {
            var ss = selfSales[i];
            if (ss.dStr > pKeys.endDate) continue;
            selfAccPV += ss.pv;
            if (ss.dStr >= pKeys.startDate && ss.dStr <= pKeys.endDate) {
                selfTermCV += ss.cv;
            }
            if (lastSaleDate === '-' ? true : (ss.dStr > lastSaleDate)) {
                lastSaleDate = ss.dStr;
            }
        }

        var subSets = getSublineSetsFastV37(mNorm, cleanId);
        var buckets = {};
        var minKey = pKeys.sortKeyNum;
        var accAPV = 0;
        var accBPV = 0;
        var accACV = 0;
        var accBCV = 0;

        subSets.setA.forEach(function(aNorm) {
            var aList = salesByMemberNormMap.get(aNorm);
            if (!aList) return;
            for (var j = 0; j < aList.length; j++) {
                var item = aList[j];
                if (item.dStr > pKeys.endDate ? true : (item.sk > pKeys.sortKeyNum)) continue;
                accAPV += item.pv;
                accACV += item.cv;
                if (item.sk < minKey) minKey = item.sk;
                if (!buckets[item.sk]) buckets[item.sk] = { a_pv: 0, b_pv: 0, a_cv: 0, b_cv: 0 };
                buckets[item.sk].a_pv += item.pv;
                buckets[item.sk].a_cv += item.cv;
            }
        });

        subSets.setB.forEach(function(bNorm) {
            var bList = salesByMemberNormMap.get(bNorm);
            if (!bList) return;
            for (var k = 0; k < bList.length; k++) {
                var item = bList[k];
                if (item.dStr > pKeys.endDate ? true : (item.sk > pKeys.sortKeyNum)) continue;
                accBPV += item.pv;
                accBCV += item.cv;
                if (item.sk < minKey) minKey = item.sk;
                if (!buckets[item.sk]) buckets[item.sk] = { a_pv: 0, b_pv: 0, a_cv: 0, b_cv: 0 };
                buckets[item.sk].b_pv += item.pv;
                buckets[item.sk].b_cv += item.cv;
            }
        });

        var bonusMapEntry = lookupBonusMapForMemberV37(cleanId, mNorm);
        var bonusBucketAtTarget = null;
        if (bonusMapEntry && typeof bonusMapEntry === 'object') {
            var bKeys = Object.keys(bonusMapEntry).sort();
            for (var bkIdx = 0; bkIdx < bKeys.length; bkIdx++) {
                var bk = bKeys[bkIdx];
                if (bk > pKeys.sortKeyNum) continue;
                var bm = bonusMapEntry[bk];
                if (!bm) continue;
                bonusBucketAtTarget = bm;
                if (bk < minKey) minKey = bk;
                if (!buckets[bk]) buckets[bk] = { a_pv: 0, b_pv: 0, a_cv: 0, b_cv: 0 };

                var bmNewAPV = parseNum(bm.newAPV !== undefined ? bm.newAPV : bm.aPV);
                var bmNewBPV = parseNum(bm.newBPV !== undefined ? bm.newBPV : bm.bPV);
                var bmNewACV = parseNum(bm.newACV !== undefined ? bm.newACV : bm.aCV);
                var bmNewBCV = parseNum(bm.newBCV !== undefined ? bm.newBCV : bm.bCV);

                if (bmNewAPV > buckets[bk].a_pv) buckets[bk].a_pv = bmNewAPV;
                if (bmNewBPV > buckets[bk].b_pv) buckets[bk].b_pv = bmNewBPV;
                if (bmNewACV > buckets[bk].a_cv) buckets[bk].a_cv = bmNewACV;
                if (bmNewBCV > buckets[bk].b_cv) buckets[bk].b_cv = bmNewBCV;
            }
        }

        var continuousKeys = buildContinuousKeysUpToTarget(minKey, pKeys.sortKeyNum);
        var cA = 0;
        var cB = 0;
        var minorSubTermCV = 0;
        var maxRecent4MinorPVUpToTarget = 0;
        var sumAllAPV = 0;
        var sumAllBPV = 0;
        var sumAllACV = 0;
        var sumAllBCV = 0;

        for (var cIdx = 0; cIdx < continuousKeys.length; cIdx++) {
            var key = continuousKeys[cIdx];
            if (key > pKeys.sortKeyNum) break;
            var b = buckets[key] ? buckets[key] : { a_pv: 0, b_pv: 0, a_cv: 0, b_cv: 0 };
            sumAllAPV += b.a_pv;
            sumAllBPV += b.b_pv;
            sumAllACV += b.a_cv;
            sumAllBCV += b.b_cv;

            var sA = cA + b.a_cv;
            var sB = cB + b.b_cv;
            var ded = Math.min(sA, sB);
            cA = sA - ded;
            cB = sB - ded;
            if (key === pKeys.sortKeyNum) minorSubTermCV = ded;

            var wA = 0;
            var wB = 0;
            for (var w = Math.max(0, cIdx - 3); w <= cIdx; w++) {
                var wb = buckets[continuousKeys[w]];
                if (wb) { wA += wb.a_pv; wB += wb.b_pv; }
            }
            var wMinor = Math.min(wA, wB);
            if (wMinor > maxRecent4MinorPVUpToTarget) maxRecent4MinorPVUpToTarget = wMinor;
        }

        accAPV = Math.max(accAPV, sumAllAPV);
        accBPV = Math.max(accBPV, sumAllBPV);
        accACV = Math.max(accACV, sumAllACV);
        accBCV = Math.max(accBCV, sumAllBCV);

        var recent4Keys = continuousKeys.slice(-4).reverse();
        while (recent4Keys.length < 4) {
            var lastK = recent4Keys.length > 0 ? recent4Keys[recent4Keys.length - 1] : pKeys.sortKeyNum;
            var kp = lastK.split('-');
            var py = parseInt(kp[0], 10);
            var pm = parseInt(kp[1], 10);
            var ph = parseInt(kp[2], 10);
            if (ph === 2) { ph = 1; } else { ph = 2; pm--; if (pm < 1) { pm = 12; py--; } }
            recent4Keys.push(py + '-' + String(pm).padStart(2, '0') + '-' + ph);
        }

        var recent4APV = 0;
        var recent4BPV = 0;
        var recent4Rows = [];
        for (var rIdx = 0; rIdx < recent4Keys.length; rIdx++) {
            var rk = recent4Keys[rIdx];
            var rb = buckets[rk] ? buckets[rk] : { a_pv: 0, b_pv: 0 };
            recent4APV += rb.a_pv;
            recent4BPV += rb.b_pv;
            recent4Rows.push({
                key: rk,
                label: formatShortKorPeriodLabel(rk),
                aPV: rb.a_pv,
                bPV: rb.b_pv
            });
        }

        if (bonusMapEntry && bonusMapEntry[pKeys.sortKeyNum]) {
            var exactB = bonusMapEntry[pKeys.sortKeyNum];
            if (parseNum(exactB.recent4APV) > recent4APV) recent4APV = parseNum(exactB.recent4APV);
            if (parseNum(exactB.recent4BPV) > recent4BPV) recent4BPV = parseNum(exactB.recent4BPV);
            if (parseNum(exactB.accAPV) > accAPV) accAPV = parseNum(exactB.accAPV);
            if (parseNum(exactB.accBPV) > accBPV) accBPV = parseNum(exactB.accBPV);
            if (parseNum(exactB.accACV) > accACV) accACV = parseNum(exactB.accACV);
            if (parseNum(exactB.accBCV) > accBCV) accBCV = parseNum(exactB.accBCV);
            if (parseNum(exactB.matchedCV) > minorSubTermCV) minorSubTermCV = parseNum(exactB.matchedCV);
        }

        var currMinorR4 = Math.min(recent4APV, recent4BPV);
        if (currMinorR4 > maxRecent4MinorPVUpToTarget) maxRecent4MinorPVUpToTarget = currMinorR4;
        var accMinorPV = Math.min(accAPV, accBPV);

        var effectiveRank = computeHistoricalRankAtPeriodV37(mNorm, cleanId, selfAccPV, maxRecent4MinorPVUpToTarget, accMinorPV, bonusBucketAtTarget);

        syncInMemoryNodeRankV37(cleanId, mNorm, effectiveRank);
        if (optCardEl) {
            enforceCardDOMRankTitleV37(optCardEl, mNorm, effectiveRank, pKeys.sortKeyNum);
        }

        var result = {
            effectiveRank: effectiveRank,
            selfAccPV: selfAccPV,
            selfTermCV: selfTermCV,
            lastSaleDate: lastSaleDate,
            minorSubTermCV: minorSubTermCV,
            recent4APV: recent4APV,
            recent4BPV: recent4BPV,
            recent4Rows: recent4Rows,
            accAPV: accAPV,
            accBPV: accBPV,
            accACV: accACV,
            accBCV: accBCV,
            pKeys: pKeys
        };

        computedMetricsByNormMap.set(mNorm, result);
        return result;
    }

    window.getBadgeThresholdSettingsV44 = function() {
        var minFound = null;
        try {
            for (var kIdx = 0; kIdx < localStorage.length; kIdx++) {
                var keyName = localStorage.key(kIdx);
                if (!keyName) continue;
                var lowerK = keyName.toLowerCase();
                if (lowerK.indexOf('badge') !== -1 ? true : (lowerK.indexOf('threshold') !== -1)) {
                    var num = parseInt(String(localStorage.getItem(keyName)).replace(/[^0-9]/g, ''), 10);
                    if (!isNaN(num) && num >= 5 && num <= 100) {
                        if (minFound === null ? true : (num < minFound)) minFound = num;
                    }
                }
            }
        } catch (e) {}
        var finalTh = (minFound !== null) ? minFound : 10;
        return { promoThreshold: finalTh, maintThreshold: finalTh };
    };

    function getRequiredMaintCvForRankV44(rankName) {
        var rUpper = String(rankName ? rankName : 'GUEST').trim().toUpperCase();
        var rLevel = RANK_LEVEL_MAP[rUpper] ? RANK_LEVEL_MAP[rUpper] : 0;
        if (rLevel < 4) return 0;
        var table = {
            'DIRECTOR': 2100000, 'EMERALD': 3500000, 'DIAMOND': 10000000,
            'GREEN DIAMOND': 19000000, 'BLUE DIAMOND': 34000000, 'RED DIAMOND': 65000000, 'CROWN': 135000000
        };
        return table[rUpper] ? table[rUpper] : 0;
    }

    function evaluateMaintStatusAndDisplayLabelV37(currRankName, totalRecognizedCV, reqMaintCV) {
        var rUpper = String(currRankName ? currRankName : 'GUEST').trim().toUpperCase();
        var currLevel = RANK_LEVEL_MAP[rUpper] ? RANK_LEVEL_MAP[rUpper] : 0;

        if (reqMaintCV > 0 && totalRecognizedCV >= reqMaintCV) {
            return {
                statusType: 'ACHIEVED_CURRENT',
                achievedRank: rUpper,
                labelHtml: '<span style="font-size:11.5px; font-weight:800; color:#10b981;">✓ 유지 달성</span>'
            };
        }

        if (currLevel <= 4) {
            return {
                statusType: 'UNACHIEVED_DIRECTOR',
                achievedRank: '',
                labelHtml: '<span style="font-size:11.5px; font-weight:800; color:#f87171;">미달성</span>'
            };
        }

        var downwardRank = '';
        for (var i = 0; i < MAINT_REQ_CV_LIST.length; i++) {
            var item = MAINT_REQ_CV_LIST[i];
            if (item.level < currLevel && totalRecognizedCV >= item.cv) {
                downwardRank = item.rank;
                break;
            }
        }

        if (downwardRank) {
            return {
                statusType: 'DOWNWARD_ACHIEVED',
                achievedRank: downwardRank,
                labelHtml: '<span style="font-size:11.5px; font-weight:800; color:#fbbf24;">하향 달성 (달성직급: ' + downwardRank + ')</span>'
            };
        }

        return {
            statusType: 'UNACHIEVED_HIGHER',
            achievedRank: '',
            labelHtml: '<span style="font-size:11.5px; font-weight:800; color:#f87171;">미달성 (달성직급: 없음)</span>'
        };
    }

    window.evaluateMemberCardBadgeStatusV44 = function(memberId, cardEl) {
        var thObj = window.getBadgeThresholdSettingsV44();
        var res = { showPromoBadge: false, showMaintBadge: false, promoPct: 0, maintPct: 0, currRank: 'GUEST' };
        if (!memberId) return res;

        var metrics = getFastComputedMemberMetricsV37(memberId, cardEl);
        if (!metrics) return res;

        var currRank = metrics.effectiveRank;
        res.currRank = currRank;

        if (currRank === 'GUEST' ? true : (currRank === 'MEMBER')) {
            res.promoPct = Math.floor((metrics.selfAccPV / 700000) * 100);
            res.showPromoBadge = (res.promoPct >= thObj.promoThreshold && res.promoPct < 100);
        } else {
            var rankTargets = {
                'MANIA': { pv: 2100000, r4: true },
                'DIRECTOR': { pv: 14000000, r4: true },
                'EMERALD': { pv: 100000000, r4: false },
                'DIAMOND': { pv: 250000000, r4: false },
                'GREEN DIAMOND': { pv: 500000000, r4: false },
                'BLUE DIAMOND': { pv: 1000000000, r4: false },
                'RED DIAMOND': { pv: 2000000000, r4: false }
            };
            var tInfo = rankTargets[currRank];
            if (tInfo) {
                var isLeftMinorBadge = (metrics.accAPV < metrics.accBPV)
                    ? true
                    : (metrics.accBPV < metrics.accAPV ? false : (metrics.recent4APV <= metrics.recent4BPV));
                var minorPV = tInfo.r4
                    ? (isLeftMinorBadge ? metrics.recent4APV : metrics.recent4BPV)
                    : Math.min(metrics.accAPV, metrics.accBPV);
                res.promoPct = Math.floor((minorPV / tInfo.pv) * 100);
                res.showPromoBadge = (res.promoPct >= thObj.promoThreshold);
            }
        }

        var reqMaintCV = getRequiredMaintCvForRankV44(currRank);
        if (reqMaintCV > 0) {
            var totalCV = metrics.minorSubTermCV + metrics.selfTermCV;
            res.maintPct = Math.floor((totalCV / reqMaintCV) * 100);
            res.showMaintBadge = (res.maintPct >= thObj.maintThreshold);
        }
        return res;
    };

    // ========================================================================
    // [45] 🌟 [Version-3.7] 비지네스 내비게이터 (하위내역 최상단 누적 PV & 소실적 라인 강조 테두리·마킹)
    // ========================================================================
    function findNavigatorBoxAndHeaderFromTargetV37(targetEl) {
        if (!targetEl ? true : !targetEl.closest) return null;
        var modalRoot = targetEl.closest('#bizNavModal');
        if (!modalRoot) return null;

        var navBody = document.getElementById('bizNavBody');
        var boxEl = (navBody && navBody.parentElement && navBody.parentElement !== document.body)
            ? navBody.parentElement
            : modalRoot;

        var boxRect = boxEl.getBoundingClientRect();
        if (boxRect.width > window.innerWidth * 0.94 && modalRoot.firstElementChild) {
            boxEl = modalRoot.firstElementChild;
            boxRect = boxEl.getBoundingClientRect();
        }

        if (navBody && navBody.contains(targetEl)) return null;
        var headerEl = boxEl.firstElementChild;

        return {
            modalRoot: modalRoot,
            box: boxEl,
            header: headerEl,
            boxRect: boxRect
        };
    }

    window.closeInstantNavigatorV37 = function() {
        var modal = document.getElementById('bizNavModal');
        if (modal) {
            modal.style.setProperty('display', 'none', 'important');
            modal.classList.add('hidden');
            modal.classList.remove('active', 'open', 'show');
        }
        var customModals = document.querySelectorAll('#bs-v16-navigator-modal, #bs-v15-direct-nav-modal');
        for (var i = 0; i < customModals.length; i++) {
            customModals[i].remove();
        }
    };

    window.closeBusinessNavigatorModal = window.closeInstantNavigatorV37;
    window.hideBusinessNavigatorModal = window.closeInstantNavigatorV37;

    function fitInstantNavigatorHeightV37() {
        var body = document.getElementById('bizNavBody');
        if (!body) return;
        body.style.maxHeight = 'none';
        body.style.height = 'auto';
        if (body.parentElement) {
            body.parentElement.style.height = 'auto';
            body.parentElement.style.maxHeight = '94vh';
        }
    }

    function ensureBizNavModalContainerExistsV37() {
        var existingModal = document.getElementById('bizNavModal');
        var existingBody = document.getElementById('bizNavBody');
        if (existingModal && existingBody) {
            var hdr = existingBody.parentElement ? existingBody.parentElement.firstElementChild : null;
            if (hdr) {
                hdr.style.setProperty('cursor', 'move', 'important');
                hdr.style.setProperty('user-select', 'none', 'important');
            }
            return { modal: existingModal, body: existingBody, badge: document.getElementById('bizNavTargetBadge') };
        }

        var modalWrap = document.createElement('div');
        modalWrap.id = 'bizNavModal';
        modalWrap.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.45); z-index:2147483645; display:none; align-items:center; justify-content:center; padding:16px;';
        modalWrap.innerHTML = [
            '<div id="bizNavDialogBox" style="width:620px; max-width:96vw; background:#0f172a; border:1.5px solid #3b82f6; border-radius:10px; box-shadow:0 25px 60px rgba(0,0,0,0.92); overflow:hidden; display:flex; flex-direction:column;">',
            '  <div id="bizNavHeaderBar" style="height:42px; background:#1e293b; border-bottom:1px solid #334155; display:flex; align-items:center; justify-content:space-between; padding:0 14px; user-select:none; cursor:move;" title="마우스로 잡고 드래그하여 창 위치를 이동할 수 있습니다">',
            '    <div style="display:flex; align-items:center; gap:6px; font-size:13px; font-weight:800; color:#f8fafc; pointer-events:none;">',
            '      <span>🧭 비지네스 내비게이터</span>',
            '      <span id="bizNavTargetBadge" style="color:#60a5fa;"></span>',
            '    </div>',
            '    <div style="display:flex; align-items:center; gap:6px;">',
            '      <span style="background:#0f172a; border:1px solid #334155; color:#64748b; padding:2px 7px; border-radius:4px; font-size:10.5px; font-family:monospace;">620 × 640</span>',
            '      <button type="button" id="bizNavFitBtnV37" style="background:#1e3a8a; border:1px solid #3b82f6; color:#bfdbfe; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:700; cursor:pointer;">내용 맞춤</button>',
            '      <button type="button" id="bizNavCloseBtnV37" style="background:#7f1d1d; border:1px solid #ef4444; color:#fecaca; padding:3px 9px; border-radius:4px; font-size:11px; font-weight:700; cursor:pointer;">닫기 ✕</button>',
            '    </div>',
            '  </div>',
            '  <div id="bizNavBody" style="padding:14px 16px; max-height:84vh; overflow-y:auto; color:#f8fafc;"></div>',
            '</div>'
        ].join('');

        document.body.appendChild(modalWrap);
        return {
            modal: modalWrap,
            body: document.getElementById('bizNavBody'),
            badge: document.getElementById('bizNavTargetBadge')
        };
    }

    function buildInstantNavigatorHtmlV37(memberId) {
        var cleanId = String(memberId).trim().toUpperCase();
        var mNorm = normNumStr(cleanId);
        var cards = Array.from(document.querySelectorAll('.node-card'));
        var cardEl = cards.find(function(c) { return extractMemberIdFromCardEl(c) === cleanId; });

        computedMetricsByNormMap.delete(mNorm);
        var metrics = getFastComputedMemberMetricsV37(cleanId, cardEl);
        if (!metrics) return { title: cleanId, html: '' };

        var mNode = memberNodeByNormMap.get(mNorm);
        var mName = mNode && mNode.name ? mNode.name : '';
        if (!mName && cardEl) {
            mName = extractMemberNameFromCardEl(cardEl, cleanId);
        }
        if (!mName) mName = cleanId;

        var currRank = metrics.effectiveRank;
        var pKeys = metrics.pKeys;

        if (currRank === 'MEMBER' ? true : (currRank === 'GUEST')) {
            var isTargetMania = Boolean(currRank === 'MEMBER' ? true : (metrics.selfAccPV >= 100000));
            var nextRank = isTargetMania ? 'MANIA' : 'MEMBER';
            var reqPV = isTargetMania ? 700000 : 100000;
            var lackPV = Math.max(0, reqPV - metrics.selfAccPV);
            var pct = reqPV > 0 ? Math.min(100, Math.floor((metrics.selfAccPV / reqPV) * 100)) : 0;
            var lackText = lackPV > 0 ? ('부족: -' + lackPV.toLocaleString('ko-KR') + ' PV') : '✓ 목표 PV 달성 완료';
            var lackColor = lackPV > 0 ? '#f87171' : '#10b981';

            var htmlMember = [
                '<div style="background:#162032; border:1px solid #2d3d5b; border-radius:8px; padding:12px 16px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between;">',
                '  <div>',
                '    <div style="font-size:11.5px; color:#94a3b8; margin-bottom:4px;">기준기수: ' + pKeys.periodLabel + ' (' + pKeys.startDate + ' ~ ' + pKeys.endDate + ')</div>',
                '    <div style="font-size:15px; font-weight:800; color:#60a5fa;">승급 목표 : <span style="color:#38bdf8;">' + currRank + '</span> ➔ <span style="color:#fbbf24;">' + nextRank + '</span></div>',
                '  </div>',
                '  <div style="background:#272324; border:1px solid #b45309; color:#fbbf24; padding:5px 12px; border-radius:6px; font-size:12.5px; font-weight:800;">본인매출 달성률: ' + pct + '%</div>',
                '</div>',
                '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; margin-bottom:14px;">',
                '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 10px; text-align:center;">',
                '    <div style="font-size:11px; color:#64748b; margin-bottom:5px;">① 본인 누적 목표 PV</div>',
                '    <div style="font-size:14.5px; font-weight:800; color:#f8fafc; font-family:monospace; margin-bottom:4px;">' + reqPV.toLocaleString('ko-KR') + ' PV</div>',
                '    <div style="font-size:11.5px; font-weight:700; color:' + lackColor + ';">' + lackText + '</div>',
                '  </div>',
                '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 10px; text-align:center;">',
                '    <div style="font-size:11px; color:#64748b; margin-bottom:5px;">② 직접추천 파트너 조건</div>',
                '    <div style="font-size:13px; font-weight:800; color:#f8fafc; margin-bottom:4px;">제한 없음 (본인 매출 승급)</div>',
                '    <div style="font-size:11.5px; font-weight:700; color:#10b981;">✓ 추천 조건 없음</div>',
                '  </div>',
                '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 10px; text-align:center;">',
                '    <div style="font-size:11px; color:#64748b; margin-bottom:5px;">③ 적용 기준 규정</div>',
                '    <div style="font-size:13px; font-weight:800; color:#fbbf24; margin-bottom:4px;">기간 제한 없음 (누적 인정)</div>',
                '    <div style="font-size:11px; color:#94a3b8;">본인 누적 매출 PV 기준 즉시 승급</div>',
                '  </div>',
                '</div>',
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; overflow:hidden; margin-bottom:14px;">',
                '  <div style="background:#1e293b; padding:8px 12px; text-align:center; font-size:12px; font-weight:800; color:#e2e8f0; border-bottom:1px solid #28354e;">본인내역 (' + nextRank + ' 승급 기준)</div>',
                '  <div style="display:grid; grid-template-columns:1fr 1.2fr 1fr 1.2fr; border-bottom:1px solid #1e293b; font-size:12px;">',
                '    <div style="padding:10px 12px; color:#94a3b8; background:#111827;">본인누적매출</div>',
                '    <div style="padding:10px 12px; text-align:right; font-weight:800; color:#ffffff; font-family:monospace;">' + metrics.selfAccPV.toLocaleString('ko-KR') + ' PV</div>',
                '    <div style="padding:10px 12px; color:#94a3b8; background:#111827; border-left:1px solid #1e293b;">최근매출일자</div>',
                '    <div style="padding:10px 12px; text-align:right; font-weight:700; color:#e2e8f0; font-family:monospace;">' + metrics.lastSaleDate + '</div>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:1fr 1.2fr 1fr 1.2fr; font-size:12px;">',
                '    <div style="padding:10px 12px; color:#94a3b8; background:#111827;">' + nextRank + ' 목표 PV</div>',
                '    <div style="padding:10px 12px; text-align:right; font-weight:800; color:#60a5fa; font-family:monospace;">' + reqPV.toLocaleString('ko-KR') + ' PV</div>',
                '    <div style="padding:10px 12px; color:#94a3b8; background:#111827; border-left:1px solid #1e293b;">승급까지 부족 PV</div>',
                '    <div style="padding:10px 12px; text-align:right; font-weight:800; color:' + lackColor + '; font-family:monospace;">-' + lackPV.toLocaleString('ko-KR') + ' PV</div>',
                '  </div>',
                '</div>',
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 14px;">',
                '  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">',
                '    <div style="font-size:12.5px; font-weight:800; color:#e2e8f0;">[' + currRank + '] 품위유지 등급 달성 현황 (기준기수: ' + pKeys.periodLabel + ')</div>',
                '    <div style="font-size:11.5px; font-weight:700; color:#94a3b8; background:#1e293b; border:1px solid #334155; padding:3px 10px; border-radius:4px;">적용 대상 아님 (DIRECTOR 직급부터 적용)</div>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">[' + currRank + '] 유지 기준 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#94a3b8;">해당 없음 (0 CV)</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">당기 본인 매출 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#e2e8f0; font-family:monospace;">' + metrics.selfTermCV.toLocaleString('ko-KR') + ' CV</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">품위유지 적용 안내</div>',
                '      <div style="font-size:12px; font-weight:700; color:#60a5fa;">DIRECTOR 승급 후 적용</div>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');

            return { title: '[' + mName + ' (' + cleanId + ')]', html: htmlMember };
        }

        var rankTargets = {
            'MANIA': { next: 'DIRECTOR', pv: 2100000, r4: true, condTitle: '② 직접추천 파트너 조건', condText: '좌/우 각 MANIA 1명' },
            'DIRECTOR': { next: 'EMERALD', pv: 14000000, r4: true, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 DIRECTOR 1명' },
            'EMERALD': { next: 'DIAMOND', pv: 100000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 DIRECTOR 1명' },
            'DIAMOND': { next: 'GREEN DIAMOND', pv: 250000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 EMERALD 1명' },
            'GREEN DIAMOND': { next: 'BLUE DIAMOND', pv: 500000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 DIAMOND 1명' },
            'BLUE DIAMOND': { next: 'RED DIAMOND', pv: 1000000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 GREEN DIAMOND 1명' },
            'RED DIAMOND': { next: 'CROWN', pv: 2000000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '좌/우 각 BLUE DIAMOND 1명' },
            'CROWN': { next: 'CROWN', pv: 2000000000, r4: false, condTitle: '② 하위 육성 파트너 조건', condText: '최고 직급 달성' }
        };
        var tObj = rankTargets[currRank] ? rankTargets[currRank] : rankTargets['MANIA'];
        var evalAPV = tObj.r4 ? metrics.recent4APV : metrics.accAPV;
        var evalBPV = tObj.r4 ? metrics.recent4BPV : metrics.accBPV;

        // 🌟 전체 누적 PV 기준으로 현재 소실적 라인 판별 (좌측 누적 PV < 우측 누적 PV 이면 좌측이 소실적)
        var isLeftMinor = (metrics.accAPV < metrics.accBPV)
            ? true
            : (metrics.accBPV < metrics.accAPV ? false : (evalAPV <= evalBPV));
        var minorPV = tObj.r4
            ? (isLeftMinor ? evalAPV : evalBPV)
            : Math.min(evalAPV, evalBPV);
        var promoShortage = Math.max(0, tObj.pv - minorPV);
        var promoPct = tObj.pv > 0 ? Math.min(100, Math.floor((minorPV / tObj.pv) * 100)) : 0;

        var minorBadgeHtml = '<span style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;background:#7f1d1d;border:1px solid #f87171;color:#fecaca;margin-left:5px;">★ 소실적</span>';
        var majorBadgeHtml = '<span style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:#1e3a8a;border:1px solid #3b82f6;color:#93c5fd;margin-left:5px;">대실적</span>';

        var leftColFrameStyle = isLeftMinor
            ? 'border:1.5px solid #f87171; border-radius:6px; background:rgba(127,29,29,0.16); box-shadow:inset 0 0 12px rgba(248,113,113,0.12); overflow:hidden;'
            : 'border:1px solid #28354e; border-radius:6px; background:#111827; overflow:hidden;';
        var rightColFrameStyle = !isLeftMinor
            ? 'border:1.5px solid #f87171; border-radius:6px; background:rgba(127,29,29,0.16); box-shadow:inset 0 0 12px rgba(248,113,113,0.12); overflow:hidden;'
            : 'border:1px solid #28354e; border-radius:6px; background:#111827; overflow:hidden;';

        var subTableSectionHtml = '';
        if (tObj.r4) {
            var leftRowsHtml = metrics.recent4Rows.map(function(r) {
                return [
                    '<div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; border-top:1px solid ' + (isLeftMinor ? 'rgba(248,113,113,0.22)' : '#1e293b') + '; font-size:11.5px;">',
                    '  <span style="color:#94a3b8;">' + r.label + ' (좌)</span>',
                    '  <span style="font-weight:700; color:' + (isLeftMinor ? '#fecaca' : '#e2e8f0') + '; font-family:monospace;">' + r.aPV.toLocaleString('ko-KR') + ' PV</span>',
                    '</div>'
                ].join('');
            }).join('');

            var rightRowsHtml = metrics.recent4Rows.map(function(r) {
                return [
                    '<div style="display:flex; align-items:center; justify-content:space-between; padding:6px 10px; border-top:1px solid ' + (!isLeftMinor ? 'rgba(248,113,113,0.22)' : '#1e293b') + '; font-size:11.5px;">',
                    '  <span style="color:#94a3b8;">' + r.label + ' (우)</span>',
                    '  <span style="font-weight:700; color:' + (!isLeftMinor ? '#fecaca' : '#e2e8f0') + '; font-family:monospace;">' + r.bPV.toLocaleString('ko-KR') + ' PV</span>',
                    '</div>'
                ].join('');
            }).join('');

            subTableSectionHtml = [
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; overflow:hidden; margin-bottom:12px;">',
                '  <div style="background:#1e293b; padding:7px 12px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #28354e;">',
                '    <span style="font-size:11px; color:#94a3b8;">기준: ' + (isLeftMinor ? '좌(A) 소실적' : '우(B) 소실적') + ' (' + minorPV.toLocaleString('ko-KR') + ' PV)</span>',
                '    <span style="font-size:12px; font-weight:800; color:#e2e8f0;">하위내역 (최근 4기수 제한 실적 합산)</span>',
                '    <span style="font-size:11px; color:#f87171; font-weight:700;">붉은 테두리 = 소실적 라인</span>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:8px;">',
                '    <div style="' + leftColFrameStyle + '">',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:' + (isLeftMinor ? 'rgba(127,29,29,0.45)' : '#1a2436') + '; border-bottom:1px solid ' + (isLeftMinor ? 'rgba(248,113,113,0.4)' : '#28354e') + '; font-size:11.5px;">',
                '        <span style="color:#cbd5e1; font-weight:800;">전체 누적 PV (좌측)' + (isLeftMinor ? minorBadgeHtml : majorBadgeHtml) + '</span>',
                '        <span style="font-weight:800; color:#fbbf24; font-family:monospace;">' + metrics.accAPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:#162032; font-size:12px;">',
                '        <span style="color:#38bdf8; font-weight:800;">4기수 합계 (좌측)</span>',
                '        <span style="font-weight:800; color:' + (isLeftMinor ? '#f87171' : '#38bdf8') + '; font-family:monospace;">' + evalAPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                leftRowsHtml,
                '    </div>',
                '    <div style="' + rightColFrameStyle + '">',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:' + (!isLeftMinor ? 'rgba(127,29,29,0.45)' : '#1a2436') + '; border-bottom:1px solid ' + (!isLeftMinor ? 'rgba(248,113,113,0.4)' : '#28354e') + '; font-size:11.5px;">',
                '        <span style="color:#cbd5e1; font-weight:800;">전체 누적 PV (우측)' + (!isLeftMinor ? minorBadgeHtml : majorBadgeHtml) + '</span>',
                '        <span style="font-weight:800; color:#fbbf24; font-family:monospace;">' + metrics.accBPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:#162032; font-size:12px;">',
                '        <span style="color:#34d399; font-weight:800;">4기수 합계 (우측)</span>',
                '        <span style="font-weight:800; color:' + (!isLeftMinor ? '#f87171' : '#34d399') + '; font-family:monospace;">' + evalBPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                rightRowsHtml,
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
        } else {
            subTableSectionHtml = [
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; overflow:hidden; margin-bottom:12px;">',
                '  <div style="background:#1e293b; padding:7px 12px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #28354e;">',
                '    <span style="font-size:11px; color:#94a3b8;">기준: ' + (isLeftMinor ? '좌(A) 소실적' : '우(B) 소실적') + '</span>',
                '    <span style="font-size:12px; font-weight:800; color:#e2e8f0;">전체누적 실적 (무한 누적 기준)</span>',
                '    <span style="font-size:11px; color:#f87171; font-weight:700;">붉은 테두리 = 소실적 라인</span>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:8px;">',
                '    <div style="' + leftColFrameStyle + '">',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:' + (isLeftMinor ? 'rgba(127,29,29,0.45)' : '#1a2436') + '; border-bottom:1px solid ' + (isLeftMinor ? 'rgba(248,113,113,0.4)' : '#28354e') + '; font-size:11.5px;">',
                '        <span style="color:#cbd5e1; font-weight:800;">전체 누적 PV (좌측)' + (isLeftMinor ? minorBadgeHtml : majorBadgeHtml) + '</span>',
                '        <span style="font-weight:800; color:#fbbf24; font-family:monospace;">' + metrics.accAPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border-bottom:1px solid #1e293b; font-size:12px;">',
                '        <span style="color:#94a3b8;">전체 누적 PV (좌)</span>',
                '        <span style="font-weight:800; color:#60a5fa; font-family:monospace;">' + evalAPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; font-size:12px;">',
                '        <span style="color:#94a3b8;">' + tObj.next + ' 부족 PV</span>',
                '        <span style="font-weight:700; color:#f87171; font-family:monospace;">-' + Math.max(0, tObj.pv - evalAPV).toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '    </div>',
                '    <div style="' + rightColFrameStyle + '">',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; background:' + (!isLeftMinor ? 'rgba(127,29,29,0.45)' : '#1a2436') + '; border-bottom:1px solid ' + (!isLeftMinor ? 'rgba(248,113,113,0.4)' : '#28354e') + '; font-size:11.5px;">',
                '        <span style="color:#cbd5e1; font-weight:800;">전체 누적 PV (우측)' + (!isLeftMinor ? minorBadgeHtml : majorBadgeHtml) + '</span>',
                '        <span style="font-weight:800; color:#fbbf24; font-family:monospace;">' + metrics.accBPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border-bottom:1px solid #1e293b; font-size:12px;">',
                '        <span style="color:#94a3b8;">전체 누적 PV (우)</span>',
                '        <span style="font-weight:800; color:#fbbf24; font-family:monospace;">' + evalBPV.toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '      <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; font-size:12px;">',
                '        <span style="color:#94a3b8;">' + tObj.next + ' 부족 PV</span>',
                '        <span style="font-weight:700; color:#f87171; font-family:monospace;">-' + Math.max(0, tObj.pv - evalBPV).toLocaleString('ko-KR') + ' PV</span>',
                '      </div>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
        }

        var reqMaintCV = getRequiredMaintCvForRankV44(currRank);
        var totalRecognizedCV = metrics.minorSubTermCV + metrics.selfTermCV;
        var maintPct = reqMaintCV > 0 ? Math.floor((totalRecognizedCV / reqMaintCV) * 100) : 0;
        var maintShortage = Math.max(0, reqMaintCV - totalRecognizedCV);

        var maintSectionHtml = '';
        if (currRank === 'MANIA') {
            maintSectionHtml = [
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 14px;">',
                '  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">',
                '    <div style="font-size:12.5px; font-weight:800; color:#e2e8f0;">[MANIA] 품위유지 등급 달성 현황 (기준기수: ' + pKeys.periodLabel + ')</div>',
                '    <div style="font-size:11.5px; font-weight:700; color:#94a3b8; background:#1e293b; border:1px solid #334155; padding:3px 10px; border-radius:4px;">적용 대상 아님 (DIRECTOR 직급부터 적용)</div>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">[MANIA] 유지 기준 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#94a3b8;">0 CV</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">해당기수 인정 소실적 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#60a5fa; font-family:monospace;">' + totalRecognizedCV.toLocaleString('ko-KR') + ' CV</div>',
                '      <div style="font-size:10px; color:#94a3b8; margin-top:2px;">(하위공제: ' + metrics.minorSubTermCV.toLocaleString('ko-KR') + ' + 본인: ' + metrics.selfTermCV.toLocaleString('ko-KR') + ')</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">품위유지 부족분 CV</div>',
                '      <div style="font-size:12px; font-weight:700; color:#f87171;">해당 없음</div>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
        } else {
            var maintEval = evaluateMaintStatusAndDisplayLabelV37(currRank, totalRecognizedCV, reqMaintCV);

            maintSectionHtml = [
                '<div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:12px 14px;">',
                '  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">',
                '    <div style="font-size:12.5px; font-weight:800; color:#e2e8f0;">[' + currRank + '] 품위유지 등급 달성 현황 (기준기수: ' + pKeys.periodLabel + ')</div>',
                '    <div style="display:flex; align-items:center; gap:8px;">',
                '      ' + maintEval.labelHtml,
                '      <span style="background:#1e293b; border:1px solid #334155; color:#f8fafc; padding:2px 8px; border-radius:4px; font-size:11.5px; font-weight:800;">달성률: ' + maintPct + '%</span>',
                '    </div>',
                '  </div>',
                '  <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; overflow:hidden; margin-bottom:10px;">',
                '    <div style="background:#1e293b; padding:5px 10px; text-align:center; font-size:11px; font-weight:800; color:#e2e8f0;">본인 당기 매출 내역</div>',
                '    <div style="display:grid; grid-template-columns:1fr 1.2fr 1fr 1.2fr; font-size:11.5px;">',
                '      <div style="padding:7px 10px; color:#94a3b8;">당기 본인 CV</div>',
                '      <div style="padding:7px 10px; text-align:right; font-weight:800; color:#fff; font-family:monospace;">' + metrics.selfTermCV.toLocaleString('ko-KR') + ' CV</div>',
                '      <div style="padding:7px 10px; color:#94a3b8; border-left:1px solid #1e293b;">최근 매출일자</div>',
                '      <div style="padding:7px 10px; text-align:right; font-weight:700; color:#e2e8f0; font-family:monospace;">' + metrics.lastSaleDate + '</div>',
                '    </div>',
                '  </div>',
                '  <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px;">',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">[' + currRank + '] 유지 기준 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#f8fafc; font-family:monospace;">' + reqMaintCV.toLocaleString('ko-KR') + ' CV</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">해당기수 인정 소실적 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:#60a5fa; font-family:monospace;">' + totalRecognizedCV.toLocaleString('ko-KR') + ' CV</div>',
                '      <div style="font-size:10px; color:#94a3b8; margin-top:2px;">(하위공제: ' + metrics.minorSubTermCV.toLocaleString('ko-KR') + ' + 본인: ' + metrics.selfTermCV.toLocaleString('ko-KR') + ')</div>',
                '    </div>',
                '    <div style="background:#111827; border:1px solid #1e293b; border-radius:6px; padding:10px; text-align:center;">',
                '      <div style="font-size:11px; color:#64748b; margin-bottom:4px;">품위유지 부족분 CV</div>',
                '      <div style="font-size:13px; font-weight:800; color:' + (maintShortage > 0 ? '#f87171' : '#10b981') + '; font-family:monospace;">' + (maintShortage > 0 ? ('-' + maintShortage.toLocaleString('ko-KR') + ' CV') : '✓ 달성 완료') + '</div>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
        }

        var fullHtml = [
            '<div style="background:#162032; border:1px solid #2d3d5b; border-radius:8px; padding:12px 16px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between;">',
            '  <div>',
            '    <div style="font-size:11.5px; color:#94a3b8; margin-bottom:4px;">기준기수: ' + pKeys.periodLabel + ' (' + pKeys.startDate + ' ~ ' + pKeys.endDate + ')</div>',
            '    <div style="font-size:15px; font-weight:800; color:#60a5fa;">승급 목표 : <span style="color:#fbbf24;">' + currRank + '</span> ➔ <span style="color:#38bdf8;">' + tObj.next + '</span></div>',
            '  </div>',
            '  <div style="background:#272324; border:1px solid #b45309; color:#fbbf24; padding:5px 12px; border-radius:6px; font-size:12.5px; font-weight:800;">소실적 달성률: ' + promoPct + '%</div>',
            '</div>',
            '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; margin-bottom:12px;">',
            '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:10px; text-align:center;">',
            '    <div style="font-size:11px; color:#64748b; margin-bottom:4px;">① 소실적 목표 PV</div>',
            '    <div style="font-size:14px; font-weight:800; color:#f8fafc; font-family:monospace; margin-bottom:3px;">' + tObj.pv.toLocaleString('ko-KR') + ' PV</div>',
            '    <div style="font-size:11px; font-weight:700; color:' + (promoShortage > 0 ? '#f87171' : '#10b981') + ';">' + (promoShortage > 0 ? ('부족: -' + promoShortage.toLocaleString('ko-KR') + ' PV') : '✓ 목표 달성') + '</div>',
            '  </div>',
            '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:10px; text-align:center;">',
            '    <div style="font-size:11px; color:#64748b; margin-bottom:4px;">' + tObj.condTitle + '</div>',
            '    <div style="font-size:12.5px; font-weight:800; color:#f8fafc; margin-bottom:3px;">' + tObj.condText + '</div>',
            '    <div style="font-size:11px; font-weight:700; color:#10b981;">✓ 계보도 라인 기준</div>',
            '  </div>',
            '  <div style="background:#151d2e; border:1px solid #28354e; border-radius:8px; padding:10px; text-align:center;">',
            '    <div style="font-size:11px; color:#64748b; margin-bottom:4px;">③ 적용 기준 규정</div>',
            '    <div style="font-size:12.5px; font-weight:800; color:' + (tObj.r4 ? '#10b981' : '#fbbf24') + '; margin-bottom:3px;">' + (tObj.r4 ? '4기수 제한 적용' : '전체 누적 인정') + '</div>',
            '    <div style="font-size:10.5px; color:#94a3b8;">' + (tObj.r4 ? '연속 4개 기수 합산 실적' : '기간 제한 없음 (무한 누적)') + '</div>',
            '  </div>',
            '</div>',
            subTableSectionHtml,
            maintSectionHtml
        ].join('');

        return { title: '[' + mName + ' (' + cleanId + ')]', html: fullHtml };
    }

    window.openInstantNavigatorV37 = function(optMemberId) {
        var targetId = optMemberId ? String(optMemberId).trim().toUpperCase() : '';

        if (!targetId && window.currentSelectedId) {
            var cand = String(window.currentSelectedId).trim().toUpperCase();
            if (isEntryMatchingCurrentMode(cand)) targetId = cand;
        }
        if (!targetId) {
            var selCard = document.querySelector('.node-card.selected, .node-card.active');
            if (selCard) targetId = extractMemberIdFromCardEl(selCard);
        }
        if (!targetId) {
            var topC = findTopMostPartnerCard();
            if (topC) targetId = extractMemberIdFromCardEl(topC);
        }
        if (!targetId) return;

        window.currentSelectedId = targetId;

        var modalRefs = ensureBizNavModalContainerExistsV37();
        var built = buildInstantNavigatorHtmlV37(targetId);

        if (modalRefs.badge) modalRefs.badge.innerText = built.title;
        modalRefs.body.innerHTML = built.html;
        modalRefs.modal.classList.remove('hidden');

        var isOverlayWrap = modalRefs.modal.querySelector('#bizNavDialogBox') !== null;
        modalRefs.modal.style.setProperty('display', isOverlayWrap ? 'flex' : 'block', 'important');

        window.renderTreeCardStatusBadgesV44(true);
    };

    window.openBusinessNavigatorModal = window.openInstantNavigatorV37;
    window.renderBusinessNavigator = window.openInstantNavigatorV37;

    window.renderTreeCardStatusBadgesV44 = function(forceRebuild) {
        ensureTreeContainerMutationObserverV37();
        syncHeaderPeriodForActiveModeV37(false);

        var cards = document.querySelectorAll('.node-card');
        if (!cards ? true : cards.length === 0) return;

        ensureGlobalSalesAndTreeIndexedV37();

        var pKeys = getActiveHeaderPeriodKeysV44();

        if (!forceRebuild) {
            for (var chk = 0; chk < cards.length; chk++) {
                var chkCard = cards[chk];
                var chkId = extractMemberIdFromCardEl(chkCard);
                if (!chkId) continue;
                var chkNorm = normNumStr(chkId);
                var periodKeyForMember = pKeys.sortKeyNum + '_' + chkNorm;
                if (periodRankByNormMap.has(periodKeyForMember)) {
                    var expectedR = periodRankByNormMap.get(periodKeyForMember);
                    var currentDomR = extractRankFromCardDOM(chkCard, '');
                    if (currentDomR !== expectedR) {
                        forceRebuild = true;
                        break;
                    }
                }
            }
        }

        var allSales = getAllActiveSalesArray();
        var thObj = window.getBadgeThresholdSettingsV44();
        var firstCardId = extractMemberIdFromCardEl(cards[0]);
        var activeMode = detectActiveCanvasModeV37();
        var mapSize = (window.lastAllMembersTeamBonusMap instanceof Map) ? window.lastAllMembersTeamBonusMap.size : 0;

        var globalStateSig = activeMode + '_' + cards.length + '_' + firstCardId + '_' + allSales.length + '_' + memberNodeByNormMap.size + '_' + binaryChildrenByParentNormMap.size + '_' + mapSize + '_' + pKeys.startDate + '_' + pKeys.endDate + '_' + thObj.promoThreshold;

        if (!forceRebuild && globalStateSig === lastDomBadgeRenderSig) {
            return;
        }
        lastDomBadgeRenderSig = globalStateSig;

        var topCard = findTopMostPartnerCard();
        var topMostNormId = topCard ? normNumStr(extractMemberIdFromCardEl(topCard)) : '';

        isEnforcingDomSync = true;
        try {
            for (var i = 0; i < cards.length; i++) {
                var card = cards[i];
                var memberId = extractMemberIdFromCardEl(card);
                if (!memberId) continue;
                var mNorm = normNumStr(memberId);
                var pKey = pKeys.sortKeyNum + '_' + mNorm;

                var oldBadges = card.querySelectorAll('.bs-card-top-badges');
                for (var o = 0; o < oldBadges.length; o++) oldBadges[o].style.display = 'none';

                var status = window.evaluateMemberCardBadgeStatusV44(memberId, card);
                var badgeWrap = card.querySelector('.bs-custom-badge-layer-v44');
                if (!status.showPromoBadge && !status.showMaintBadge) {
                    cachedBadgeHtmlByPeriodAndNormMap.set(pKey, { html: '', justify: 'flex-end' });
                    if (badgeWrap) badgeWrap.remove();
                    continue;
                }

                card.style.setProperty('overflow', 'visible', 'important');
                if (!badgeWrap) {
                    badgeWrap = document.createElement('div');
                    badgeWrap.className = 'bs-custom-badge-layer-v44';
                    card.appendChild(badgeWrap);
                }
                badgeWrap.setAttribute('data-badge-member-id', memberId);

                var justify = (status.showMaintBadge && status.showPromoBadge) ? 'space-between' : (status.showMaintBadge ? 'flex-start' : 'flex-end');
                var isTopMost = (mNorm === topMostNormId);
                if (isTopMost) {
                    badgeWrap.style.cssText = 'position:absolute !important; top:6px !important; left:calc(100% + 5px) !important; display:flex !important; flex-direction:column !important; gap:4px !important; z-index:999 !important; pointer-events:auto !important;';
                } else {
                    badgeWrap.style.cssText = 'position:absolute !important; top:-9px !important; left:-2px !important; right:-2px !important; width:calc(100% + 4px) !important; display:flex !important; flex-direction:row !important; justify-content:' + justify + ' !important; z-index:999 !important; pointer-events:auto !important;';
                }

                var htmlParts = [];
                if (status.showMaintBadge) {
                    var maintBadgeText = (status.maintPct >= 100) ? '유지달성' : ('유지 ' + status.maintPct + '%');
                    htmlParts.push('<span class="bs-v37-badge-btn" data-badge-member-id="' + memberId + '" style="display:inline-flex;align-items:center;height:16px;padding:0 5px;background:#34966b;color:#fff;border:1px solid #86efac;border-radius:6px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.7);cursor:pointer;" title="클릭 시 비지네스 내비게이터 즉시 열기">' + maintBadgeText + '</span>');
                }
                if (status.showPromoBadge) {
                    htmlParts.push('<span class="bs-v37-badge-btn" data-badge-member-id="' + memberId + '" style="display:inline-flex;align-items:center;height:16px;padding:0 5px;background:#c88a2e;color:#fff;border:1px solid #fcd34d;border-radius:2px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.7);cursor:pointer;" title="클릭 시 비지네스 내비게이터 즉시 열기">승급 ' + status.promoPct + '%</span>');
                }
                var builtHtml = htmlParts.join('');
                cachedBadgeHtmlByPeriodAndNormMap.set(pKey, { html: builtHtml, justify: justify });
                badgeWrap.innerHTML = builtHtml;
            }
        } finally {
            isEnforcingDomSync = false;
        }
    };

    function isHeaderCompassButtonElement(el) {
        if (!el ? true : !el.closest) return null;
        var btn = el.closest('button, a, div[role="button"], span');
        if (!btn) return null;
        if (btn.children.length > 2) return null;
        var txt = String(btn.innerText ? btn.innerText : '').trim();
        var title = String(btn.getAttribute('title') ? btn.getAttribute('title') : '').trim();
        var id = String(btn.id ? btn.id : '').toLowerCase();
        if (
            txt === '🧭' ? true :
            title.indexOf('내비게이터') !== -1 ? true :
            title.indexOf('네비게이터') !== -1 ? true :
            id.indexOf('biznav') !== -1 ? true :
            id.indexOf('compass') !== -1 ? true :
            id.indexOf('navigator') !== -1
        ) {
            if (btn.closest('#bizNavModal')) return null;
            return btn;
        }
        return null;
    }

    function isNavigatorCloseButtonOrBackdrop(targetEl) {
        if (!targetEl) return false;
        if (navDragState.isDragging ? true : navDragState.hasMoved) return false;

        var navModal = document.getElementById('bizNavModal');
        if (!navModal) return false;

        var mRect = navModal.getBoundingClientRect();
        if (targetEl === navModal && mRect.width >= window.innerWidth * 0.92) {
            return true;
        }

        if (targetEl.closest && targetEl.closest('#bizNavModal')) {
            var btn = targetEl.closest('button, a, span[role="button"], div[role="button"]');
            if (btn) {
                var txt = String(btn.innerText ? btn.innerText : '').trim();
                var bId = String(btn.id ? btn.id : '').toLowerCase();
                var bCls = String(btn.className ? btn.className : '').toLowerCase();
                if (
                    txt.indexOf('닫기') !== -1 ? true :
                    txt === '✕' ? true :
                    txt === '✖' ? true :
                    txt === 'X' ? true :
                    txt === '×' ? true :
                    bId.indexOf('close') !== -1 ? true :
                    bCls.indexOf('close') !== -1
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    function isNavigatorFitButton(targetEl) {
        if (!targetEl ? true : !targetEl.closest) return false;
        if (!targetEl.closest('#bizNavModal')) return false;
        var btn = targetEl.closest('button, a, span[role="button"]');
        if (!btn) return false;
        var txt = String(btn.innerText ? btn.innerText : '').trim();
        var bId = String(btn.id ? btn.id : '').toLowerCase();
        return Boolean(txt.indexOf('내용 맞춤') !== -1 ? true : (bId.indexOf('fit') !== -1));
    }

    function handleFastInterceptV37(e) {
        if (isNavigatorCloseButtonOrBackdrop(e.target)) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            window.closeInstantNavigatorV37();
            return;
        }

        if (isNavigatorFitButton(e.target)) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (e.type === 'mousedown') {
                fitInstantNavigatorHeightV37();
            }
            return;
        }

        var navBtnInfo = isHeaderPeriodNavButtonV37(e.target);
        if (navBtnInfo) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (e.type === 'mousedown') {
                var activeMode = detectActiveCanvasModeV37();
                var curStore = modePeriodStoreV37[activeMode] ? modePeriodStoreV37[activeMode] : getDefaultPeriodForModeV37(activeMode);
                var nextPeriod = shiftHalfMonthPeriodV37(curStore.startDate, curStore.endDate, navBtnInfo.dir);
                window.applyTimeSlipPeriodChangeV37(nextPeriod.startDate, nextPeriod.endDate, true);
            }
            return;
        }

        if (e.type === 'mousedown' && e.button === 0) {
            var dragInfo = findNavigatorBoxAndHeaderFromTargetV37(e.target);
            if (dragInfo && dragInfo.box) {
                var isBtn = e.target.closest && e.target.closest('button, a, input, select');
                if (!isBtn) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.stopImmediatePropagation) e.stopImmediatePropagation();

                    var bRect = dragInfo.box.getBoundingClientRect();
                    navDragState.isDragging = true;
                    navDragState.hasMoved = false;
                    navDragState.targetEl = dragInfo.box;
                    navDragState.startX = e.clientX;
                    navDragState.startY = e.clientY;
                    navDragState.origLeft = bRect.left;
                    navDragState.origTop = bRect.top;

                    dragInfo.box.style.setProperty('position', 'fixed', 'important');
                    dragInfo.box.style.setProperty('left', Math.round(bRect.left) + 'px', 'important');
                    dragInfo.box.style.setProperty('top', Math.round(bRect.top) + 'px', 'important');
                    dragInfo.box.style.setProperty('right', 'auto', 'important');
                    dragInfo.box.style.setProperty('bottom', 'auto', 'important');
                    dragInfo.box.style.setProperty('margin', '0', 'important');
                    dragInfo.box.style.setProperty('transform', 'none', 'important');
                    return;
                }
            }
        }

        var badgeTarget = e.target && e.target.closest ? e.target.closest('.bs-custom-badge-layer-v44, .bs-v37-badge-btn') : null;
        if (badgeTarget) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (e.type === 'mousedown') {
                var mId = badgeTarget.getAttribute('data-badge-member-id');
                if (!mId) {
                    var parentCard = badgeTarget.closest('.node-card');
                    mId = extractMemberIdFromCardEl(parentCard);
                }
                if (mId) {
                    window.openInstantNavigatorV37(mId);
                }
            }
            return;
        }

        var compassBtn = isHeaderCompassButtonElement(e.target);
        if (compassBtn) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (e.type === 'mousedown') {
                window.openInstantNavigatorV37();
            }
            return;
        }

        if (e.type === 'click') {
            var clickedBtn = e.target && e.target.closest ? e.target.closest('button') : null;
            if (clickedBtn) {
                var bTxt = String(clickedBtn.innerText ? clickedBtn.innerText : '').trim();
                if (bTxt === 'VJ' ? true : (bTxt === 'VK' ? true : (bTxt.indexOf('매출') !== -1 ? true : (bTxt.indexOf('저장') !== -1 ? true : (bTxt.indexOf('등록') !== -1))))) {
                    indexedSalesCount = -1;
                    indexedPeriodKey = '';
                    periodRankByNormMap.clear();
                    cachedBadgeHtmlByPeriodAndNormMap.clear();
                    lastDomBadgeRenderSig = '';
                    setTimeout(function() {
                        syncHeaderPeriodForActiveModeV37(false);
                        window.renderTreeCardStatusBadgesV44(true);
                    }, 60);
                    setTimeout(function() {
                        syncHeaderPeriodForActiveModeV37(false);
                        window.renderTreeCardStatusBadgesV44(true);
                    }, 250);
                }
            }
        }

        if (e.type === 'mousedown' ? true : (e.type === 'click')) {
            var cardTarget = e.target && e.target.closest ? e.target.closest('.node-card') : null;
            if (cardTarget) {
                var cId = extractMemberIdFromCardEl(cardTarget);
                if (cId) {
                    window.currentSelectedId = cId;
                    fastApplyCachedRanksAndBadgesToAllCardsV37();
                    Promise.resolve().then(fastApplyCachedRanksAndBadgesToAllCardsV37);
                }
            }
        }
    }

    window.addEventListener('mousedown', handleFastInterceptV37, true);
    window.addEventListener('click', handleFastInterceptV37, true);

    function handleCanvasDragClampV37(e) {
        if (navDragState.isDragging && navDragState.targetEl) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();

            var dx = e.clientX - navDragState.startX;
            var dy = e.clientY - navDragState.startY;
            if (Math.abs(dx) > 2 ? true : (Math.abs(dy) > 2)) {
                navDragState.hasMoved = true;
            }

            var newL = Math.round(navDragState.origLeft + dx);
            var newT = Math.round(navDragState.origTop + dy);

            if (newT < 4) newT = 4;
            if (newT > window.innerHeight - 45) newT = window.innerHeight - 45;

            navDragState.targetEl.style.setProperty('position', 'fixed', 'important');
            navDragState.targetEl.style.setProperty('left', newL + 'px', 'important');
            navDragState.targetEl.style.setProperty('top', newT + 'px', 'important');
            navDragState.targetEl.style.setProperty('right', 'auto', 'important');
            navDragState.targetEl.style.setProperty('bottom', 'auto', 'important');
            navDragState.targetEl.style.setProperty('margin', '0', 'important');
            navDragState.targetEl.style.setProperty('transform', 'none', 'important');
            return;
        }

        if (e.buttons === 1 ? true : (e.which === 1)) {
            window.clampCanvasTopPartnerBoundaryV42();
        }
    }

    window.addEventListener('mousemove', handleCanvasDragClampV37, true);
    window.addEventListener('mousemove', function(e) {
        if (!navDragState.isDragging && (e.buttons === 1 ? true : (e.which === 1))) {
            window.clampCanvasTopPartnerBoundaryV42();
        }
    }, false);

    window.addEventListener('mouseup', function(e) {
        if (navDragState.isDragging) {
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            navDragState.isDragging = false;
            setTimeout(function() {
                navDragState.hasMoved = false;
            }, 60);
            return;
        }
        window.clampCanvasTopPartnerBoundaryV42();
    }, true);
    window.addEventListener('mouseup', function() {
        if (!navDragState.isDragging) window.clampCanvasTopPartnerBoundaryV42();
    }, false);

    function handleCanvasWheelAndScrollClampV37(e) {
        if (e.target && e.target.closest && (e.target.closest('#bizNavModal') ? true : e.target.closest('#bs-line-move-custom-modal-v43'))) {
            return;
        }
        window.clampCanvasTopPartnerBoundaryV42();
        requestAnimationFrame(window.clampCanvasTopPartnerBoundaryV42);
        setTimeout(window.clampCanvasTopPartnerBoundaryV42, 20);
    }

    window.addEventListener('wheel', handleCanvasWheelAndScrollClampV37, { passive: true, capture: false });
    window.addEventListener('scroll', handleCanvasWheelAndScrollClampV37, { passive: true, capture: true });
    window.addEventListener('touchmove', handleCanvasWheelAndScrollClampV37, { passive: true, capture: false });

    function wrapSyncPostGuardV37(fnName) {
        if (typeof window[fnName] === 'function' && !window[fnName]._v37Wrapped) {
            var origFn = window[fnName];
            var wrappedFn = function() {
                var r = origFn.apply(this, arguments);
                syncHeaderPeriodForActiveModeV37(false);
                fastApplyCachedRanksAndBadgesToAllCardsV37();
                window.clampCanvasTopPartnerBoundaryV42();
                return r;
            };
            wrappedFn._v37Wrapped = true;
            window[fnName] = wrappedFn;
        }
    }

    wrapSyncPostGuardV37('renderTree');
    wrapSyncPostGuardV37('executeNodeSingleClick');
    wrapSyncPostGuardV37('calculateLocalPerformance');

    ensureTreeContainerMutationObserverV37();
    setTimeout(function() {
        syncHeaderPeriodForActiveModeV37(false);
        window.renderTreeCardStatusBadgesV44(true);
        window.clampCanvasTopPartnerBoundaryV42();
    }, 100);
    setTimeout(function() {
        syncHeaderPeriodForActiveModeV37(false);
        window.renderTreeCardStatusBadgesV44(true);
        window.clampCanvasTopPartnerBoundaryV42();
    }, 350);
    setTimeout(function() {
        syncHeaderPeriodForActiveModeV37(false);
        window.renderTreeCardStatusBadgesV44(true);
        window.clampCanvasTopPartnerBoundaryV42();
    }, 800);

    setInterval(function() {
        window.renderTreeCardStatusBadgesV44(false);
    }, 250);

    console.log('[Cellvia Sim] Subline Total PV & Accurate Minor-Leg Patch Loaded:', PATCH_VERSION);
})();
// ============================================================================
// [46] 매출기간검색 수정·저장 DB 직접 반영(토큰 쿼리 보정) + 삭제 복구 + 좌측 선택 마킹 + 이중 스크롤 제거 + 좌/우 라인 필터링 [Version-4.7]
// - 1) GET/POST 요청 URL에 token 쿼리 파라미터를 포함해 main.js XHR 래퍼의 GET 헤더 누락 해결 -> DB UPDATE 100% 반영
// - 2) 저장 성공 시 iframe 내 [조회] 버튼을 자동 클릭해 목록·합계 및 메인 계보도 즉시 동기화
// - 3) 표 제일 좌측에 [선택] 체크박스 열 추가, 선택 시 해당 행 강조 마킹(배경 + 좌측 표시선)으로 비교·대조 지원
// - 4) 이중 스크롤바 제거 및 [전체 / 좌(A) / 우(B)] 라인 필터링·실시간 건수·합계 CV/PV 갱신 유지
// ============================================================================
(function initSalesIframeLineFilterAndMarkPatchV4_7() {
    var activeLineFilter = 'ALL'; // 'ALL' | 'A' | 'B'
    var isApplyingFilter = false;
    var TOKEN_KEY = 'BS_AUTH_TOKEN_V3';

    function getApiBase() {
        return (window.API_BASE || 'http://127.0.0.1:3005').replace(/\/+$/, '');
    }

    function getAuthToken() {
        return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
    }

    function getActiveCanvasMode() {
        var firstCard = document.querySelector('.node-card');
        if (firstCard && /VJ-\d+/i.test(firstCard.innerText || '')) return 'vj';
        return (String(window.currentCanvasMode || '').toLowerCase() === 'vj') ? 'vj' : 'main';
    }

    function normId(val) {
        if (!val) return '';
        var s = String(val).trim().toLowerCase();
        if (!s || s === '-') return '';
        var prefix = '';
        if (s.indexOf('vj') === 0) prefix = 'vj_';
        else if (s.indexOf('vk') === 0) prefix = 'vk_';
        else prefix = (getActiveCanvasMode() === 'vj') ? 'vj_' : 'vk_';
        var num = s.replace(/^v[kj]-?0*/, '');
        return prefix + (num || '0');
    }

    function parseNum(str) {
        var n = Number(String(str || '').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function getSelectedPartnerSublineSets() {
        var setA = new Set();
        var setB = new Set();
        var nameToNorm = new Map();

        document.querySelectorAll('.node-card').forEach(function(card) {
            var txt = String(card.innerText || '');
            var m = txt.match(/V[KJ]-\d+/i);
            if (!m) return;
            var id = m[0].toUpperCase();
            var nId = normId(id);
            var lines = txt.split('\n').map(function(l) { return l.trim(); }).filter(Boolean);
            for (var i = 0; i < lines.length; i++) {
                if (lines[i].toUpperCase() === id && i + 1 < lines.length) {
                    nameToNorm.set(lines[i + 1], nId);
                    break;
                }
            }
        });

        var targetId = window.currentSelectedId;
        if (!targetId) {
            var sel = document.querySelector('.node-card.selected, .node-card.active') || document.querySelector('.node-card');
            if (sel) {
                var sm = String(sel.innerText || '').match(/V[KJ]-\d+/i);
                if (sm) targetId = sm[0].toUpperCase();
            }
        }
        if (!targetId) return { targetId: '', setA: setA, setB: setB, nameToNorm: nameToNorm };

        var node = (typeof window.findMemberNode === 'function') ? window.findMemberNode(targetId) : null;

        function walk(n, outSet) {
            if (!n) return;
            var rawId = n.id || n.member_id || n.memberId || '';
            var nid = normId(rawId);
            if (nid && !outSet.has(nid)) {
                outSet.add(nid);
                if (n.name) nameToNorm.set(String(n.name).trim(), nid);
            }
            if (n.left) walk(n.left, outSet);
            if (n.right) walk(n.right, outSet);
            if (Array.isArray(n.children)) {
                n.children.forEach(function(ch) { walk(ch, outSet); });
            }
        }

        if (node) {
            if (typeof window.getSublinePartnerSets === 'function') {
                try {
                    var sub = window.getSublinePartnerSets(node);
                    if (sub && sub.setA && sub.setB) {
                        sub.setA.forEach(function(id) { setA.add(normId(id)); });
                        sub.setB.forEach(function(id) { setB.add(normId(id)); });
                    }
                } catch (e) {}
            }
            if (setA.size === 0 && node.left) walk(node.left, setA);
            if (setB.size === 0 && node.right) walk(node.right, setB);
        }

        var selfNorm = normId(targetId);
        setA.delete(selfNorm);
        setB.delete(selfNorm);

        return { targetId: targetId, setA: setA, setB: setB, nameToNorm: nameToNorm };
    }

    function findSalesIframeContext() {
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            var ifr = iframes[i];
            var rect = ifr.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            try {
                var doc = ifr.contentDocument || (ifr.contentWindow && ifr.contentWindow.document);
                if (!doc || !doc.body) continue;
                var bodyTxt = String(doc.body.innerText || '');
                if (bodyTxt.indexOf('전체기간') !== -1 || bodyTxt.indexOf('조회 건수') !== -1) {
                    return { iframe: ifr, win: ifr.contentWindow, doc: doc };
                }
            } catch (e) {}
        }
        return null;
    }

    function readRowValues(rowEl) {
        var memberId = rowEl.getAttribute('data-member-id') || '';
        if (!memberId) {
            var m = String(rowEl.innerText || '').match(/V[KJ]-\d+/i);
            if (m) memberId = m[0].toUpperCase();
        }
        var sel = rowEl.querySelector('select');
        var category = sel ? String(sel.value || '매출').trim() : '매출';

        var inputs = Array.from(rowEl.querySelectorAll('input:not([type="checkbox"])'));
        var dateVal = '';
        var numVals = [];

        inputs.forEach(function(inp) {
            var v = String(inp.value || '').trim();
            if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(v) || inp.type === 'date') {
                dateVal = v.replace(/[./]/g, '-');
            } else {
                numVals.push(parseNum(v));
            }
        });

        var cv = numVals.length >= 2 ? numVals[numVals.length - 2] : (numVals[0] || 0);
        var pv = numVals.length >= 2 ? numVals[numVals.length - 1] : cv;

        return { memberId: memberId, category: category, date: dateVal, cv: cv, pv: pv };
    }

    // 🌟 [핵심] '저장' 버튼 클릭 시 token 쿼리를 포함해 실제 DB id를 조회하고 직접 UPDATE 실행
    function bindDirectDbSaveHandler(doc) {
        if (!doc || doc._bsDirectSaveBoundV47) return;
        doc._bsDirectSaveBoundV47 = true;

        doc.addEventListener('click', async function(e) {
            var saveBtn = e.target && e.target.closest ? e.target.closest('button') : null;
            if (!saveBtn || String(saveBtn.innerText || '').trim() !== '저장') return;

            var row = saveBtn.closest('tr');
            if (!row) return;

            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();

            var cur = readRowValues(row);
            var origMember = row.dataset.bsOrigMember || cur.memberId;
            var origDate = row.dataset.bsOrigDate || cur.date;
            var origCv = Number(row.dataset.bsOrigCv || 0);
            var origPv = Number(row.dataset.bsOrigPv || 0);

            if (!cur.memberId || !cur.date) {
                alert('회원번호 또는 매출일자가 올바르지 않습니다.');
                return;
            }

            var origBtnText = saveBtn.innerText;
            saveBtn.disabled = true;
            saveBtn.innerText = '저장중...';

            try {
                var apiBase = getApiBase();
                var token = getAuthToken();
                var mode = getActiveCanvasMode();
                var headers = {
                    'Content-Type': 'application/json',
                    'x-auth-token': token,
                    'x-canvas-mode': mode
                };

                // 1) token 쿼리 포함하여 해당 회원의 실제 DB 매출 목록 조회
                var listUrl = apiBase + '/api/sales/history?member_id=' + encodeURIComponent(origMember) +
                    '&canvasMode=' + encodeURIComponent(mode) +
                    '&token=' + encodeURIComponent(token);

                var listRes = await fetch(listUrl, { method: 'GET', headers: headers });
                if (!listRes.ok) throw new Error('매출 조회 실패 (HTTP ' + listRes.status + ')');

                var listRows = await listRes.json();
                var matched = null;

                if (Array.isArray(listRows)) {
                    matched = listRows.find(function(r) {
                        var rDate = String(r.transaction_date || '').slice(0, 10);
                        return rDate === origDate && Number(r.cv || 0) === origCv && Number(r.pv || 0) === origPv;
                    });
                    if (!matched) {
                        matched = listRows.find(function(r) {
                            return String(r.transaction_date || '').slice(0, 10) === origDate;
                        });
                    }
                }

                // 2) 찾은 DB id로 UPDATE 요청
                var payload = {
                    id: matched ? matched.id : undefined,
                    _dbId: matched ? matched.id : undefined,
                    member_id: cur.memberId,
                    category: cur.category,
                    transaction_date: cur.date,
                    cv: cur.cv,
                    pv: cur.pv,
                    _canvasMode: mode
                };

                var saveUrl = apiBase + '/api/sales/history?canvasMode=' + encodeURIComponent(mode) +
                    '&token=' + encodeURIComponent(token);

                var saveRes = await fetch(saveUrl, {
                    method: 'POST',
                    headers: headers,
                    body: JSON.stringify(payload)
                });

                if (!saveRes.ok) throw new Error('매출 저장 실패 (HTTP ' + saveRes.status + ')');
                var saveData = await saveRes.json();

                console.log('[Version-4.7] 매출 DB 수정 완료:', { matchedId: matched ? matched.id : null, payload: payload, res: saveData });

                row.dataset.bsOrigMember = cur.memberId;
                row.dataset.bsOrigDate = cur.date;
                row.dataset.bsOrigCv = String(cur.cv);
                row.dataset.bsOrigPv = String(cur.pv);

                saveBtn.innerText = '저장됨 ✓';
                saveBtn.style.background = '#059669';
                saveBtn.style.color = '#ffffff';

                // 메인 계보도 및 하단 실적 집계 즉시 동기화
                if (typeof window.fetchSalesHistory === 'function') {
                    await window.fetchSalesHistory();
                }
                if (typeof window.renderTreeCardStatusBadgesV44 === 'function') {
                    window.renderTreeCardStatusBadgesV44(true);
                }
                if (window.currentSelectedId && typeof window.calculateLocalPerformance === 'function') {
                    try { window.calculateLocalPerformance(window.currentSelectedId); } catch (ex) {}
                }

                // 0.6초 후 iframe 내 '조회' 버튼 자동 클릭하여 DB 최신 목록으로 즉시 갱신
                setTimeout(function() {
                    var searchBtn = Array.from(doc.querySelectorAll('button')).find(function(b) {
                        return String(b.innerText || '').trim() === '조회';
                    });
                    if (searchBtn) {
                        searchBtn.click();
                    } else {
                        saveBtn.innerText = origBtnText;
                        saveBtn.style.background = '';
                        saveBtn.style.color = '';
                        saveBtn.disabled = false;
                    }
                }, 600);
            } catch (err) {
                console.error('[Version-4.7] 매출 저장 실패:', err);
                alert('매출 저장 중 오류가 발생했습니다: ' + err.message);
                saveBtn.innerText = origBtnText;
                saveBtn.disabled = false;
            }
        }, true);
    }

    function patchIframeFetchAndAuth(win) {
        if (!win || win._bsFetchPatchedV47) return;
        win._bsFetchPatchedV47 = true;

        var apiBase = getApiBase();
        win.API_BASE = apiBase;
        win.API_BASE_URL = apiBase;

        var origIframeFetch = win.fetch;
        if (typeof origIframeFetch === 'function') {
            win.fetch = async function(input, init) {
                init = init || {};
                var token = getAuthToken();
                var urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
                var method = String(init.method || 'GET').toUpperCase();

                var fixedUrl = urlStr;
                if (typeof input === 'string') {
                    if (/^https?:\/\/(127\.0\.0\.1|localhost):(3000|3001)\//i.test(fixedUrl)) {
                        fixedUrl = fixedUrl.replace(/^https?:\/\/(127\.0\.0\.1|localhost):(3000|3001)/i, apiBase);
                    } else if (fixedUrl.indexOf('/api/') === 0) {
                        fixedUrl = apiBase + fixedUrl;
                    }
                    if ((fixedUrl.indexOf('/api/') !== -1 || fixedUrl.indexOf(apiBase) === 0) && fixedUrl.indexOf('token=') === -1 && token) {
                        fixedUrl += (fixedUrl.indexOf('?') === -1 ? '?' : '&') + 'token=' + encodeURIComponent(token);
                    }
                    input = fixedUrl;
                }

                if (fixedUrl.indexOf('/api/') !== -1 || fixedUrl.indexOf(apiBase) === 0) {
                    init.headers = Object.assign({}, init.headers || {}, {
                        'x-auth-token': token
                    });
                }

                var res = await origIframeFetch.call(win, input, init);

                if (res && res.ok && (method === 'DELETE' || method === 'POST' || method === 'PUT')) {
                    setTimeout(async function() {
                        try {
                            if (typeof window.fetchSalesHistory === 'function') await window.fetchSalesHistory();
                            if (typeof window.renderTreeCardStatusBadgesV44 === 'function') window.renderTreeCardStatusBadgesV44(true);
                        } catch (e) {}
                    }, 150);
                }
                return res;
            };
        }
    }

    function ensureMarkStyleInjected(doc) {
        if (!doc || !doc.head || doc.getElementById('bs-v44-mark-style')) return;
        var style = doc.createElement('style');
        style.id = 'bs-v44-mark-style';
        style.textContent = [
            '.bs-row-marked-v44, .bs-row-marked-v44 > td, .bs-row-marked-v44 > div {',
            '  background-color: rgba(245, 158, 11, 0.24) !important;',
            '}',
            '.bs-row-marked-v44 > td:first-child, .bs-row-marked-v44 > div:first-child {',
            '  box-shadow: inset 4px 0 0 #fbbf24 !important;',
            '}',
            '.bs-chk-cell-v44 {',
            '  width: 38px !important; min-width: 38px !important; max-width: 42px !important;',
            '  text-align: center !important; vertical-align: middle !important; padding: 4px !important;',
            '}',
            '.bs-chk-input-v44 {',
            '  width: 15px; height: 15px; cursor: pointer; accent-color: #f59e0b; vertical-align: middle;',
            '}'
        ].join('\n');
        doc.head.appendChild(style);
    }

    function findInnermostTextEl(doc, predicate) {
        var candidates = doc.querySelectorAll('div, span, p');
        var found = null;
        for (var i = 0; i < candidates.length; i++) {
            var el = candidates[i];
            if (el.closest('.bs-sales-line-filter-bar-v44')) continue;
            var t = String(el.innerText || '').trim();
            if (predicate(t)) {
                if (!found || found.contains(el)) {
                    found = el;
                }
            }
        }
        return found;
    }

    function findSalesRowsInDoc(doc) {
        var rows = [];
        var seen = new Set();
        var buttons = doc.querySelectorAll('button');
        for (var i = 0; i < buttons.length; i++) {
            var btn = buttons[i];
            if (String(btn.innerText || '').trim() !== '삭제') continue;
            var row = btn.closest('tr');
            if (!row) {
                var curr = btn.parentElement;
                while (curr && curr !== doc.body) {
                    if (/V[KJ]-\d+/i.test(String(curr.innerText || '')) || curr.querySelectorAll('input').length >= 2) {
                        row = curr;
                        break;
                    }
                    curr = curr.parentElement;
                }
            }
            if (row && !seen.has(row)) {
                seen.add(row);
                rows.push(row);
            }
        }
        return rows;
    }

    function ensureCheckboxesAndMarking(doc, rows) {
        ensureMarkStyleInjected(doc);

        var table = doc.querySelector('table');
        if (table && table.tHead) {
            var headRow = table.tHead.querySelector('tr');
            if (headRow && !headRow.querySelector('.bs-chk-head-v44')) {
                var th = doc.createElement('th');
                th.className = 'bs-chk-head-v44 bs-chk-cell-v44';
                th.title = '전체 선택 / 해제';
                th.innerHTML = '<input type="checkbox" class="bs-chk-input-v44 bs-chk-all-v44" title="현재 표시된 행 전체 선택/해제">';
                headRow.insertBefore(th, headRow.firstChild);

                var allChk = th.querySelector('.bs-chk-all-v44');
                allChk.addEventListener('change', function() {
                    var checked = allChk.checked;
                    var curRows = findSalesRowsInDoc(doc);
                    curRows.forEach(function(r) {
                        if (r.style.display === 'none') return;
                        var cb = r.querySelector('.bs-row-chk-v44');
                        if (cb) {
                            cb.checked = checked;
                            r.classList.toggle('bs-row-marked-v44', checked);
                        }
                    });
                    updateMarkedCountBadge(doc);
                });
            }
        }

        rows.forEach(function(row) {
            if (!row.dataset.bsOrigCaptured) {
                var initVals = readRowValues(row);
                row.dataset.bsOrigMember = initVals.memberId;
                row.dataset.bsOrigDate = initVals.date;
                row.dataset.bsOrigCv = String(initVals.cv);
                row.dataset.bsOrigPv = String(initVals.pv);
                row.dataset.bsOrigCaptured = '1';
            }

            if (row.querySelector('.bs-row-chk-v44')) return;

            var isTr = (row.tagName === 'TR');
            var cell = doc.createElement(isTr ? 'td' : 'div');
            cell.className = 'bs-chk-cell-v44';
            cell.innerHTML = '<input type="checkbox" class="bs-chk-input-v44 bs-row-chk-v44" title="비교 대조용 행 마킹">';
            row.insertBefore(cell, row.firstChild);

            var cb = cell.querySelector('.bs-row-chk-v44');
            cb.addEventListener('change', function(e) {
                e.stopPropagation();
                row.classList.toggle('bs-row-marked-v44', cb.checked);
                updateMarkedCountBadge(doc);
            });

            cell.addEventListener('click', function(e) {
                if (e.target === cb) return;
                cb.checked = !cb.checked;
                row.classList.toggle('bs-row-marked-v44', cb.checked);
                updateMarkedCountBadge(doc);
            });
        });

        updateMarkedCountBadge(doc);
    }

    function updateMarkedCountBadge(doc) {
        var badge = doc.querySelector('.bs-marked-count-wrap-v44');
        if (!badge) return;
        var markedRows = doc.querySelectorAll('.bs-row-marked-v44');
        var cnt = markedRows.length;
        if (cnt > 0) {
            badge.style.display = 'inline-flex';
            var txtEl = badge.querySelector('.bs-marked-count-txt-v44');
            if (txtEl) txtEl.innerText = '선택 ' + cnt + '건';
        } else {
            badge.style.display = 'none';
        }
    }

    function fixIframeDoubleScrollbar(ifr, doc, rows) {
        if (ifr && ifr.parentElement) {
            ifr.parentElement.style.setProperty('overflow', 'hidden', 'important');
        }
        if (doc.documentElement) {
            doc.documentElement.style.setProperty('overflow', 'hidden', 'important');
            doc.documentElement.style.setProperty('height', '100%', 'important');
        }
        if (doc.body) {
            doc.body.style.setProperty('overflow', 'hidden', 'important');
            doc.body.style.setProperty('height', '100%', 'important');
            doc.body.style.setProperty('display', 'flex', 'important');
            doc.body.style.setProperty('flex-direction', 'column', 'important');
            doc.body.style.setProperty('box-sizing', 'border-box', 'important');
        }

        var anchor = (rows && rows.length > 0) ? rows[0].parentElement : doc.querySelector('table');
        if (!anchor) return;

        var win = doc.defaultView || window;
        var scrollAncestors = [];
        var curr = anchor;
        while (curr && curr !== doc.body && curr !== doc.documentElement) {
            var st = win.getComputedStyle(curr);
            if (st.overflowY === 'auto' || st.overflowY === 'scroll' || curr.scrollHeight > curr.clientHeight + 4) {
                scrollAncestors.push(curr);
            }
            curr = curr.parentElement;
        }

        if (scrollAncestors.length >= 1) {
            scrollAncestors[0].style.setProperty('overflow-y', 'auto', 'important');
            scrollAncestors[0].style.setProperty('flex', '1 1 auto', 'important');
            scrollAncestors[0].style.setProperty('min-height', '0', 'important');
            for (var i = 1; i < scrollAncestors.length; i++) {
                scrollAncestors[i].style.setProperty('overflow-y', 'hidden', 'important');
                scrollAncestors[i].style.setProperty('display', 'flex', 'important');
                scrollAncestors[i].style.setProperty('flex-direction', 'column', 'important');
                scrollAncestors[i].style.setProperty('flex', '1 1 auto', 'important');
                scrollAncestors[i].style.setProperty('min-height', '0', 'important');
            }
        }
    }

    function ensureIframeFilterBarMounted(doc, countEl) {
        var bar = doc.querySelector('.bs-sales-line-filter-bar-v44');
        if (bar) return bar;

        bar = doc.createElement('div');
        bar.className = 'bs-sales-line-filter-bar-v44';
        bar.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:2px 8px; background:#0f172a; border:1px solid #334155; border-radius:6px; margin:0 10px;';
        bar.innerHTML = [
            '<span style="font-size:11px; color:#94a3b8; font-weight:700; margin-right:2px;">라인:</span>',
            '<button type="button" data-line-filter="ALL" style="padding:2px 9px; border-radius:4px; font-size:11px; font-weight:700; cursor:pointer; border:1px solid #60a5fa; background:#2563eb; color:#fff;">전체</button>',
            '<button type="button" data-line-filter="A" style="padding:2px 9px; border-radius:4px; font-size:11px; font-weight:700; cursor:pointer; border:1px solid #334155; background:#1e293b; color:#94a3b8;">좌(A)</button>',
            '<button type="button" data-line-filter="B" style="padding:2px 9px; border-radius:4px; font-size:11px; font-weight:700; cursor:pointer; border:1px solid #334155; background:#1e293b; color:#94a3b8;">우(B)</button>',
            '<span class="bs-marked-count-wrap-v44" style="display:none; align-items:center; gap:4px; margin-left:6px; padding-left:6px; border-left:1px solid #334155;">',
            '  <span class="bs-marked-count-txt-v44" style="font-size:11px; font-weight:800; color:#fbbf24;">선택 0건</span>',
            '  <button type="button" class="bs-clear-marks-btn-v44" style="padding:1px 6px; border-radius:4px; font-size:10.5px; font-weight:700; cursor:pointer; border:1px solid #b45309; background:#451a03; color:#fde68a;">해제</button>',
            '</span>'
        ].join('');

        if (countEl && countEl.parentElement) {
            countEl.parentElement.insertBefore(bar, countEl.nextSibling);
        }

        bar.addEventListener('click', function(e) {
            var clearBtn = e.target && e.target.closest ? e.target.closest('.bs-clear-marks-btn-v44') : null;
            if (clearBtn) {
                e.preventDefault();
                e.stopPropagation();
                doc.querySelectorAll('.bs-row-chk-v44, .bs-chk-all-v44').forEach(function(cb) { cb.checked = false; });
                doc.querySelectorAll('.bs-row-marked-v44').forEach(function(r) { r.classList.remove('bs-row-marked-v44'); });
                updateMarkedCountBadge(doc);
                return;
            }

            var btn = e.target && e.target.closest ? e.target.closest('button[data-line-filter]') : null;
            if (!btn) return;
            e.preventDefault();
            e.stopPropagation();
            activeLineFilter = btn.getAttribute('data-line-filter') || 'ALL';
            updateFilterButtonStyles(doc);
            applySalesIframeFilter();
        });

        updateFilterButtonStyles(doc);
        return bar;
    }

    function updateFilterButtonStyles(doc) {
        doc.querySelectorAll('.bs-sales-line-filter-bar-v44 button[data-line-filter]').forEach(function(btn) {
            var val = btn.getAttribute('data-line-filter');
            if (val === activeLineFilter) {
                btn.style.background = val === 'A' ? '#0284c7' : (val === 'B' ? '#059669' : '#2563eb');
                btn.style.borderColor = val === 'A' ? '#38bdf8' : (val === 'B' ? '#34d399' : '#60a5fa');
                btn.style.color = '#ffffff';
            } else {
                btn.style.background = '#1e293b';
                btn.style.borderColor = '#334155';
                btn.style.color = '#94a3b8';
            }
        });
    }

    function extractRowMemberNorm(rowEl, nameToNorm) {
        var txt = String(rowEl.innerText || '');
        var m = txt.match(/V[KJ]-\d+/i);
        if (m) return normId(m[0]);

        var inputs = rowEl.querySelectorAll('input:not([type="checkbox"])');
        for (var i = 0; i < inputs.length; i++) {
            var im = String(inputs[i].value || '').match(/V[KJ]-\d+/i);
            if (im) return normId(im[0]);
        }

        var foundNorm = '';
        nameToNorm.forEach(function(nId, name) {
            if (!foundNorm && name && name.length >= 2 && txt.indexOf(name) !== -1) {
                foundNorm = nId;
            }
        });
        return foundNorm;
    }

    function extractRowCvPv(rowEl) {
        var vals = readRowValues(rowEl);
        return { cv: vals.cv, pv: vals.pv };
    }

    function applySalesIframeFilter() {
        if (isApplyingFilter) return;
        isApplyingFilter = true;
        try {
            var ctx = findSalesIframeContext();
            if (!ctx) return;

            var doc = ctx.doc;
            patchIframeFetchAndAuth(ctx.win);
            bindDirectDbSaveHandler(doc);

            var countEl = findInnermostTextEl(doc, function(t) {
                return t.indexOf('조회 건수:') === 0 && t.length < 40;
            });
            var sumEl = findInnermostTextEl(doc, function(t) {
                return t.indexOf('합계 CV:') !== -1 && t.indexOf('합계 PV:') !== -1 && t.length < 90;
            });

            var rows = findSalesRowsInDoc(doc);
            fixIframeDoubleScrollbar(ctx.iframe, doc, rows);
            ensureIframeFilterBarMounted(doc, countEl);
            ensureCheckboxesAndMarking(doc, rows);

            var subInfo = getSelectedPartnerSublineSets();
            var visibleCount = 0;
            var sumCV = 0;
            var sumPV = 0;

            rows.forEach(function(row) {
                var show = true;
                if (activeLineFilter !== 'ALL') {
                    var rowNorm = extractRowMemberNorm(row, subInfo.nameToNorm);
                    if (activeLineFilter === 'A') {
                        show = Boolean(rowNorm && subInfo.setA.has(rowNorm));
                    } else if (activeLineFilter === 'B') {
                        show = Boolean(rowNorm && subInfo.setB.has(rowNorm));
                    }
                }

                row.style.display = show ? '' : 'none';

                if (show) {
                    visibleCount++;
                    var cvpv = extractRowCvPv(row);
                    sumCV += cvpv.cv;
                    sumPV += cvpv.pv;
                }
            });

            var lineTag = activeLineFilter === 'A' ? ' [좌(A)라인]' : (activeLineFilter === 'B' ? ' [우(B)라인]' : '');
            if (countEl) {
                countEl.innerText = '조회 건수: ' + visibleCount + '건' + lineTag;
            }
            if (sumEl) {
                sumEl.innerText = '합계 CV: ' + sumCV.toLocaleString('ko-KR') + ' CV / 합계 PV: ' + sumPV.toLocaleString('ko-KR') + ' PV';
            }
        } finally {
            isApplyingFilter = false;
        }
    }

    setInterval(applySalesIframeFilter, 300);
    setTimeout(applySalesIframeFilter, 200);

    console.log('[Cellvia Sim] Sales Direct DB Update (Token Query Fix), Delete Fix, Row Marking & Line Filter Loaded: Version-4.7');
})();
// ============================================================================
// [47] 실적집계창 추천수당(Direct Bonus) 누락 보정 패치 [Version-1.0]
// - 1) 추천인 ID 비교 시 앞자리 0(VJ-00017 vs VJ-017 등)을 정규화하여 추천 파트너 100% 매칭
// - 2) computeAllMembersTeamBonusByPeriod 결과 Map에 0-패딩 키('001' 등)를 함께 등록해 당시 직급 누락 해결
// - 3) DB 요율 미로드 시 MEMBER 이상 기본 추천수당 요율(12%) 안전 폴백 적용
// ============================================================================
(function initDirectBonusFixPatchV1_0() {
    function normNoZero(val) {
        if (!val) return '';
        return String(val).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function normKeepZero(val) {
        if (!val) return '';
        return String(val).trim().toLowerCase().replace(/^v[kj]-?/, '');
    }

    // 1) 추천수당 요율 안전 폴백 (GUEST 0%, MEMBER 이상 DB 요율 우선 / 미로드 시 12%)
    var origGetDirectRate = window.getDirectBonusRate;
    window.getDirectBonusRate = function(rankName) {
        var r = String(rankName || '').trim().toUpperCase();
        if (!r || r === 'GUEST' || r === 'CUSTOMER') return 0;
        if (typeof origGetDirectRate === 'function') {
            var dbRate = origGetDirectRate(r);
            if (typeof dbRate === 'number' && dbRate > 0) return dbRate;
        }
        return 0.12;
    };

    // 2) 직추천 파트너 매핑 시 앞자리 0 불일치(VJ-00017 vs VJ-017) 완전 해결
    window.getDirectRecommendedPartnersMap = function(targetMember) {
        var recMap = new Map();
        if (!targetMember || !targetMember.id) return recMap;

        var targetNoZero = normNoZero(targetMember.id);
        var targetName = String(targetMember.name || '').trim();
        var allMembers = (typeof window.getUniqueMembers === 'function') ? window.getUniqueMembers() : [];

        var rollupChk = document.getElementById('chk-rollup') || document.querySelector('#perfWidget input[type="checkbox"]');
        var isRollup = rollupChk ? rollupChk.checked : true;

        function registerPartner(m) {
            var k1 = normKeepZero(m.id);
            var k2 = normNoZero(m.id);
            if (k1) recMap.set(k1, m);
            if (k2) recMap.set(k2, m);
        }

        allMembers.forEach(function(m) {
            if (!m || !m.id) return;
            var mNoZero = normNoZero(m.id);
            if (!mNoZero || mNoZero === targetNoZero) return;

            var rId = m.recId || m.recommender_id || m.recommenderId || m.rec_id || '';
            var rNoZero = normNoZero(rId);
            var rName = String(m.recName || m.recommender_name || m.recommenderName || m.rec_name || '').trim();

            if ((rNoZero && rNoZero === targetNoZero) || (!rNoZero && targetName && rName === targetName)) {
                registerPartner(m);
                return;
            }

            if (isRollup && rNoZero) {
                var currRecId = rId;
                var visited = new Set([mNoZero]);
                while (currRecId) {
                    var currNoZero = normNoZero(currRecId);
                    if (!currNoZero || visited.has(currNoZero)) break;
                    visited.add(currNoZero);

                    var recNode = (typeof window.findMemberNode === 'function') ? window.findMemberNode(currRecId) : null;
                    if (!recNode) break;

                    var recRank = String(recNode.rank || recNode.rank_name || '').toUpperCase();
                    if (window.getDirectBonusRate(recRank) <= 0) {
                        var nextRecId = recNode.recId || recNode.recommender_id || recNode.rec_id || '';
                        if (normNoZero(nextRecId) === targetNoZero) {
                            registerPartner(m);
                            break;
                        }
                        currRecId = nextRecId;
                    } else {
                        break;
                    }
                }
            }
        });

        return recMap;
    };

    // 3) teamBonusMap에 앞자리 0 패딩 키('001', '017')도 동시 등록하여 당시 직급 조회 누락 방지
    var origComputeTeamBonus = window.computeAllMembersTeamBonusByPeriod;
    if (typeof origComputeTeamBonus === 'function' && !origComputeTeamBonus._directBonusKeyFixed) {
        var wrappedCompute = function() {
            var map = origComputeTeamBonus.apply(this, arguments);
            if (map instanceof Map) {
                var entries = Array.from(map.entries());
                entries.forEach(function(pair) {
                    var k = String(pair[0] || '');
                    var val = pair[1];
                    if (/^\d+$/.test(k) && k.length < 3) {
                        var padded = k.padStart(3, '0');
                        if (!map.has(padded)) map.set(padded, val);
                    }
                });
            }
            return map;
        };
        wrappedCompute._directBonusKeyFixed = true;
        window.computeAllMembersTeamBonusByPeriod = wrappedCompute;
    }

    console.log('[Cellvia Sim] Direct Bonus (추천수당) Fix Patch Loaded: Version-1.0');
})();
// ============================================================================
// [48] 보상플랜 요약표 한/일 언어 전환 + 프로모션 카드(품위유지수당 합산) + 최하단 주석 [Version-2.2]
// ============================================================================
(function initCompPlanPromoCardsPatchV2_2() {
    var LANG_KEY = 'BS_COMP_PLAN_LANG_V2';

    function buildCompPlanHtml(lang) {
        var isJa = (lang === 'ja');

        var t = isJa ? {
            docTitle: 'Compensation Plan (マーケティングプラン要約)',
            subtitle: 'マーケティングプラン要約',
            thTitle: 'タイトル',
            thPv: 'タイトル獲得PV<br>(無限累積)',
            thSub: '購読基準CV',
            thBonusGroup: '手当支給基準CV',
            thDirect: '紹介手当',
            thTeam: '支援手当',
            thMatch: '紹介マッチング手当',
            gens: ['1代', '2代', '3代', '4代', '5代'],
            thMaintVol: '維持ボリュームCV',
            thMaintPay: 'タイトル維持手当',
            thFastPower: 'ファストパワー手当',
            none: 'なし',
            fpHtml: '<b>▷ プラン1</b>: 左側レッグに2名紹介 → 10万ウォン<br><br><b>▷ プラン2</b>: 左側直接紹介2名が各2名紹介 → 20万ウォン<br><br><b>▷ プラン3</b>: 右側直接紹介2名が各2名紹介 → 30万ウォン<br><br>(毎月最大60万ウォン)',
            rows: {
                guestPv: '会員登録時',
                memberPv: '1PV以上〜70万PV未満',
                maniaPv: '70万PV以上',
                drPv: '小実績210万PV / 直接MA 70万:MA 70万',
                emPv: '小実績1,400万PV / 直接MA 70万:MA 70万',
                dmPv: '小実績1億PV / 紹介系列DR 1:1',
                gdmPv: '小実績3億PV / EM 1:1 & DM 2期維持',
                bdmPv: '小実績10億PV / DM 1:1 & GDM 2期維持',
                rdmPv: '小実績30億PV / GDM 1:1 & BDM 2期維持',
                crPv: '小実績100億PV / BDM 1:1',
                sub1: '1万 CV', sub3: '3万 CV', sub7: '7万 CV',
                mvDr: '210万 CV', mvEm: '350万 CV', mvDm: '1,000万 CV', mvGdm: '1,900万 CV', mvBdm: '3,400万 CV', mvRdm: '6,500万 CV', mvCr: '13,500万 CV',
                mpDr: '15万ウォン', mpEm: '30万ウォン', mpDm: '75万ウォン', mpGdm: '140万ウォン', mpBdm: '230万ウォン', mpRdm: '400万ウォン', mpCr: '600万ウォン'
            },
            promoUpBadge: '昇格',
            promoUpTitle: 'タイトル昇格プロモーション',
            promoUpTag: '昇格プロモーション',
            promoMaintBadge: 'タイトル維持',
            promoMaintTitle: 'タイトル維持プロモーション (品目 + 維持手当)',
            promoMaintTag: 'タイトル維持プロモーション',
            totalLabel: '会員価格 合計',
            maintTotalLabel: '総特典合計 (会員価格+手当)',
            bonusItemName: 'タイトル維持手当',
            bonusQtyTag: '手当',
            won: 'ウォン',
            items: {
                ampoule: 'アンプル',
                ampoule20: 'アンプル(20%)',
                mist: 'ミスト',
                serum: 'セラム',
                scalpia: 'スカルピアアンプル',
                chroma: 'クロマデバイス',
                gungae: 'グンエ',
                confidence: 'コンフィデンスオイル',
                premium: 'プレミアムアンプル'
            },
            noteTitle: '※ ご案内および注意事項',
            notes: [
                '締め期数基準：毎月 1日〜15日（前期） / 16日〜末日（後期）の月2回締め切りとなります。',
                'Director / Emerald 昇格は直近連続4期以内の小実績PV合算基準が適用され、Diamond以上は無制限累積が適用されます。',
                'タイトル維持手当は該当期数の小実績控除CVと本人当期CVを合算して判定されます。',
                '紹介マッチング手当は圧縮ロールアップ（Roll-up）基準が適用されます。',
                'プロモーション構成品および会員価格は会社の方針により変更される場合があります。'
            ]
        } : {
            docTitle: 'Compensation Plan (보상플랜 요약)',
            subtitle: '보상플랜 요약표',
            thTitle: '직급',
            thPv: '직급 획득 PV<br>(무한 누적)',
            thSub: '구독 기준 CV',
            thBonusGroup: '수당 지급 기준 CV',
            thDirect: '추천수당',
            thTeam: '지원수당',
            thMatch: '추천매칭수당',
            gens: ['1대', '2대', '3대', '4대', '5대'],
            thMaintVol: '유지 볼륨 CV',
            thMaintPay: '품위유지수당',
            thFastPower: '패스트파워수당',
            none: '없음',
            fpHtml: '<b>▷ 플랜 1</b>: 좌측 레그에 2명 추천 → 10만원<br><br><b>▷ 플랜 2</b>: 좌측 직추천 2명이 각 2명 추천 → 20만원<br><br><b>▷ 플랜 3</b>: 우측 직추천 2명이 각 2명 추천 → 30만원<br><br>(매월 최대 60만원)',
            rows: {
                guestPv: '회원가입 시',
                memberPv: '1PV 이상 ~ 70만 PV 미만',
                maniaPv: '70만 PV 이상',
                drPv: '소실적 210만 PV / 직접 MA 70만 : MA 70만',
                emPv: '소실적 1,400만 PV / 직접 MA 70만 : MA 70만',
                dmPv: '소실적 1억 PV / 추천계열 DR 1:1',
                gdmPv: '소실적 3억 PV / EM 1:1 & DM 2기 유지',
                bdmPv: '소실적 10억 PV / DM 1:1 & GDM 2기 유지',
                rdmPv: '소실적 30억 PV / GDM 1:1 & BDM 2기 유지',
                crPv: '소실적 100억 PV / BDM 1:1',
                sub1: '1만 CV', sub3: '3만 CV', sub7: '7만 CV',
                mvDr: '210만 CV', mvEm: '350만 CV', mvDm: '1,000만 CV', mvGdm: '1,900만 CV', mvBdm: '3,400만 CV', mvRdm: '6,500만 CV', mvCr: '13,500만 CV',
                mpDr: '15만원', mpEm: '30만원', mpDm: '75만원', mpGdm: '140만원', mpBdm: '230만원', mpRdm: '400만원', mpCr: '600만원'
            },
            promoUpBadge: '승급',
            promoUpTitle: '직급 승급 프로모션',
            promoUpTag: '승급 프로모션',
            promoMaintBadge: '품위유지',
            promoMaintTitle: '직급 품위유지 프로모션 (물품 + 품위유지수당)',
            promoMaintTag: '품위유지 프로모션',
            totalLabel: '회원가 합계',
            maintTotalLabel: '총 혜택 합계 (회원가+수당)',
            bonusItemName: '품위유지수당',
            bonusQtyTag: '수당',
            won: '원',
            items: {
                ampoule: '앰플',
                ampoule20: '앰플(20%)',
                mist: '미스트',
                serum: '세럼',
                scalpia: '스칼피아앰플',
                chroma: '크로마디바이스',
                gungae: '궁애',
                confidence: '컨피던스오일',
                premium: '프리미엄앰플'
            },
            noteTitle: '※ 안내 및 유의사항',
            notes: [
                '마감 기수 기준: 매월 1일~15일(전기수) / 16일~말일(후기수) 월 2회 마감됩니다.',
                'Director / Emerald 승급은 최근 연속 4기수 이내 소실적 PV 합산 기준이 적용되며, Diamond 이상은 기간 제한 없이 무한 누적됩니다.',
                '품위유지수당은 해당 기수 소실적 공제 CV와 본인 당기 CV를 합산하여 달성 여부를 판정합니다.',
                '추천매칭수당은 압축 롤업(Roll-up) 기준이 적용됩니다.',
                '프로모션 구성품목 및 회원가는 회사 정책에 따라 변경될 수 있습니다.'
            ]
        };

        var notesHtml = t.notes.map(function(line) {
            return '<li>' + line + '</li>';
        }).join('');

        return [
            '<!DOCTYPE html><html lang="' + (isJa ? 'ja' : 'ko') + '"><head><meta charset="UTF-8"><title>' + t.docTitle + '</title>',
            '<style>',
            '*{box-sizing:border-box}',
            'body{margin:0;padding:18px 22px 26px;background:#fff;color:#1e293b;font-family:"Pretendard",Meiryo,-apple-system,sans-serif}',
            '.cp-header{position:relative;text-align:center;margin-bottom:14px;min-height:54px}',
            '.cp-title{display:inline-block;font-family:Georgia,serif;font-size:26px;font-weight:700;color:#1e3a8a;border-bottom:2.5px solid #2563eb;padding-bottom:3px;margin:0 0 5px 0}',
            '.cp-subtitle{font-size:14px;font-weight:700;color:#334155;margin:0}',
            '.lang-switch{position:absolute;top:2px;right:0;display:inline-flex;align-items:center;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:999px;padding:3px;gap:2px}',
            '.lang-btn{border:none;background:transparent;color:#475569;font-size:11.5px;font-weight:800;padding:4px 12px;border-radius:999px;cursor:pointer;transition:all .15s}',
            '.lang-btn.active{background:#1d4ed8;color:#fff;box-shadow:0 1px 4px rgba(29,78,216,0.35)}',
            '.table-scroll{width:100%;overflow-x:auto}',
            'table{width:100%;min-width:980px;border-collapse:collapse;border:1.5px solid #94a3b8;font-size:11.5px}',
            'th{background:#8e9aaf;color:#0f172a;font-weight:700;padding:7px 6px;border:1px solid #cbd5e1;white-space:nowrap}',
            'td{border:1px solid #e2e8f0;padding:7px 6px;text-align:center}',
            'th.col-gen,td.col-gen{min-width:40px;white-space:nowrap}',
            'th.col-nowrap,td.col-nowrap{white-space:nowrap}',
            'td.col-title{font-weight:800;white-space:nowrap;min-width:96px}',
            'td.col-pv{text-align:left;min-width:210px;line-height:1.35}',
            'td.col-fp{text-align:left;min-width:220px;line-height:1.5}',
            '.promo-wrap{margin-top:22px;padding-top:16px;border-top:2px solid #e2e8f0}',
            '.promo-section{margin-bottom:16px}',
            '.promo-section:last-child{margin-bottom:0}',
            '.promo-sec-head{display:flex;align-items:center;gap:8px;margin-bottom:10px}',
            '.promo-badge{display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:800;color:#fff}',
            '.promo-badge.upgrade{background:#1d4ed8}',
            '.promo-badge.maint{background:#047857}',
            '.promo-sec-title{font-size:14px;font-weight:800;color:#0f172a}',
            '.promo-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}',
            '.promo-card{background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 2px 6px rgba(15,23,42,0.06)}',
            '.promo-card-top{display:flex;align-items:center;justify-content:space-between;padding:9px 12px;border-bottom:1px solid #e2e8f0}',
            '.promo-card.upgrade .promo-card-top{background:#eff6ff}',
            '.promo-card.maint .promo-card-top{background:#ecfdf5}',
            '.promo-rank{font-size:13.5px;font-weight:800;letter-spacing:0.3px}',
            '.promo-card.upgrade .promo-rank{color:#1e40af}',
            '.promo-card.maint .promo-rank{color:#065f46}',
            '.promo-tag{font-size:10.5px;font-weight:700;color:#64748b}',
            '.promo-items{padding:10px 12px;flex:1;display:flex;flex-direction:column;gap:6px}',
            '.promo-item{display:flex;align-items:center;justify-content:space-between;font-size:12px;padding-bottom:5px;border-bottom:1px dashed #e2e8f0}',
            '.promo-item:last-child{border-bottom:none;padding-bottom:0}',
            '.promo-item.bonus-row{background:#ecfdf5;margin:2px -6px 0;padding:6px;border-radius:6px;border-bottom:none;border:1px solid #a7f3d0}',
            '.promo-item.bonus-row .promo-item-name{color:#065f46}',
            '.promo-item.bonus-row .promo-item-qty{background:#047857;color:#fff}',
            '.promo-item.bonus-row .promo-item-price{color:#047857;font-weight:800}',
            '.promo-item-left{display:flex;align-items:center;gap:6px}',
            '.promo-item-name{font-weight:700;color:#1e293b}',
            '.promo-item-qty{font-size:10.5px;font-weight:700;color:#475569;background:#e2e8f0;padding:1px 6px;border-radius:4px}',
            '.promo-item-price{font-family:monospace;font-weight:600;color:#475569;white-space:nowrap}',
            '.promo-card-foot{display:flex;align-items:center;justify-content:space-between;padding:9px 12px;background:#fff;border-top:1.5px solid #e2e8f0}',
            '.promo-total-label{font-size:11px;font-weight:700;color:#64748b}',
            '.promo-total-val{font-size:14px;font-weight:800;font-family:monospace}',
            '.promo-card.upgrade .promo-total-val{color:#1d4ed8}',
            '.promo-card.maint .promo-total-val{color:#047857}',
            '.cp-notes{margin-top:20px;padding:12px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #64748b;border-radius:6px;font-size:11.5px;color:#475569;line-height:1.6}',
            '.cp-notes-title{font-weight:800;color:#1e293b;margin-bottom:6px;font-size:12px}',
            '.cp-notes ul{margin:0;padding-left:18px}',
            '.cp-notes li{margin-bottom:3px}',
            '.cp-notes li:last-child{margin-bottom:0}',
            '</style></head><body>',
            '<div class="cp-header">',
            '  <h1 class="cp-title">Compensation Plan</h1>',
            '  <p class="cp-subtitle">' + t.subtitle + '</p>',
            '  <div class="lang-switch" role="group" aria-label="Language Switch">',
            '    <button type="button" class="lang-btn' + (!isJa ? ' active' : '') + '" data-lang="ko">한국어</button>',
            '    <button type="button" class="lang-btn' + (isJa ? ' active' : '') + '" data-lang="ja">日本語</button>',
            '  </div>',
            '</div>',
            '<div class="table-scroll"><table><thead>',
            '  <tr><th rowspan="3">' + t.thTitle + '</th><th rowspan="3">' + t.thPv + '</th><th rowspan="3">' + t.thSub + '</th><th colspan="10">' + t.thBonusGroup + '</th></tr>',
            '  <tr><th rowspan="2">' + t.thDirect + '</th><th rowspan="2">' + t.thTeam + '</th><th colspan="5">' + t.thMatch + '</th><th rowspan="2">' + t.thMaintVol + '</th><th rowspan="2">' + t.thMaintPay + '</th><th rowspan="2">' + t.thFastPower + '</th></tr>',
            '  <tr><th class="col-gen">' + t.gens[0] + '</th><th class="col-gen">' + t.gens[1] + '</th><th class="col-gen">' + t.gens[2] + '</th><th class="col-gen">' + t.gens[3] + '</th><th class="col-gen">' + t.gens[4] + '</th></tr>',
            '</thead><tbody>',
            '  <tr><td class="col-title">Customer</td><td>-</td><td rowspan="4" class="col-nowrap">' + t.none + '</td><td class="col-nowrap">0%</td><td class="col-nowrap">0%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-nowrap">-</td><td class="col-nowrap">-</td><td rowspan="11" class="col-fp">' + t.fpHtml + '</td></tr>',
            '  <tr><td class="col-title">Guest</td><td class="col-pv">' + t.rows.guestPv + '</td><td class="col-nowrap">0%</td><td class="col-nowrap">0%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td rowspan="2" class="col-nowrap">' + t.none + '</td><td rowspan="2" class="col-nowrap">-</td></tr>',
            '  <tr><td class="col-title">Member</td><td class="col-pv">' + t.rows.memberPv + '</td><td rowspan="9" class="col-nowrap">12%</td><td rowspan="7" class="col-nowrap">12%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td></tr>',
            '  <tr><td class="col-title">Mania</td><td class="col-pv">' + t.rows.maniaPv + '</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-nowrap">-</td><td class="col-nowrap">-</td></tr>',
            '  <tr><td class="col-title">Director</td><td class="col-pv">' + t.rows.drPv + '</td><td rowspan="2" class="col-nowrap">' + t.rows.sub1 + '</td><td class="col-gen">10%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-nowrap">' + t.rows.mvDr + '</td><td class="col-nowrap">' + t.rows.mpDr + '</td></tr>',
            '  <tr><td class="col-title">Emerald</td><td class="col-pv">' + t.rows.emPv + '</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-nowrap">' + t.rows.mvEm + '</td><td class="col-nowrap">' + t.rows.mpEm + '</td></tr>',
            '  <tr><td class="col-title">Diamond</td><td class="col-pv">' + t.rows.dmPv + '</td><td rowspan="3" class="col-nowrap">' + t.rows.sub3 + '</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">5%</td><td class="col-gen">-</td><td class="col-gen">-</td><td class="col-nowrap">' + t.rows.mvDm + '</td><td class="col-nowrap">' + t.rows.mpDm + '</td></tr>',
            '  <tr><td class="col-title">Green Diamond</td><td class="col-pv">' + t.rows.gdmPv + '</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">5%</td><td class="col-gen">2%</td><td class="col-gen">-</td><td class="col-nowrap">' + t.rows.mvGdm + '</td><td class="col-nowrap">' + t.rows.mpGdm + '</td></tr>',
            '  <tr><td class="col-title">Blue Diamond</td><td class="col-pv">' + t.rows.bdmPv + '</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">5%</td><td class="col-gen">3%</td><td class="col-gen">-</td><td class="col-nowrap">' + t.rows.mvBdm + '</td><td class="col-nowrap">' + t.rows.mpBdm + '</td></tr>',
            '  <tr><td class="col-title">Red Diamond</td><td class="col-pv">' + t.rows.rdmPv + '</td><td rowspan="2" class="col-nowrap">' + t.rows.sub7 + '</td><td rowspan="2" class="col-nowrap">10%</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">5%</td><td class="col-gen">3%</td><td class="col-gen">2%</td><td class="col-nowrap">' + t.rows.mvRdm + '</td><td class="col-nowrap">' + t.rows.mpRdm + '</td></tr>',
            '  <tr><td class="col-title">Crown</td><td class="col-pv">' + t.rows.crPv + '</td><td class="col-gen">10%</td><td class="col-gen">5%</td><td class="col-gen">5%</td><td class="col-gen">3%</td><td class="col-gen">3%</td><td class="col-nowrap">' + t.rows.mvCr + '</td><td class="col-nowrap">' + t.rows.mpCr + '</td></tr>',
            '</tbody></table></div>',
            '<div class="promo-wrap">',
            '  <div class="promo-section">',
            '    <div class="promo-sec-head"><span class="promo-badge upgrade">' + t.promoUpBadge + '</span><span class="promo-sec-title">' + t.promoUpTitle + '</span></div>',
            '    <div class="promo-grid">',
            '      <div class="promo-card upgrade">',
            '        <div class="promo-card-top"><span class="promo-rank">DIRECTOR</span><span class="promo-tag">' + t.promoUpTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.ampoule + '</span><span class="promo-item-qty">1BOX</span></div><span class="promo-item-price">220,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.mist + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">36,300' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.serum + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">38,500' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.totalLabel + '</span><span class="promo-total-val">294,800' + t.won + '</span></div>',
            '      </div>',
            '      <div class="promo-card upgrade">',
            '        <div class="promo-card-top"><span class="promo-rank">EMERALD</span><span class="promo-tag">' + t.promoUpTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.scalpia + '</span><span class="promo-item-qty">2BOX</span></div><span class="promo-item-price">143,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.chroma + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">275,000' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.totalLabel + '</span><span class="promo-total-val">561,000' + t.won + '</span></div>',
            '      </div>',
            '      <div class="promo-card upgrade">',
            '        <div class="promo-card-top"><span class="promo-rank">DIAMOND</span><span class="promo-tag">' + t.promoUpTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.gungae + '</span><span class="promo-item-qty">4BOX</span></div><span class="promo-item-price">242,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.confidence + '</span><span class="promo-item-qty">2EA</span></div><span class="promo-item-price">121,000' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.totalLabel + '</span><span class="promo-total-val">1,210,000' + t.won + '</span></div>',
            '      </div>',
            '    </div>',
            '  </div>',
            '  <div class="promo-section">',
            '    <div class="promo-sec-head"><span class="promo-badge maint">' + t.promoMaintBadge + '</span><span class="promo-sec-title">' + t.promoMaintTitle + '</span></div>',
            '    <div class="promo-grid">',
            '      <div class="promo-card maint">',
            '        <div class="promo-card-top"><span class="promo-rank">DIRECTOR</span><span class="promo-tag">' + t.promoMaintTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.ampoule20 + '</span><span class="promo-item-qty">1BOX</span></div><span class="promo-item-price">220,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.mist + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">36,300' + t.won + '</span></div>',
            '          <div class="promo-item bonus-row"><div class="promo-item-left"><span class="promo-item-name">' + t.bonusItemName + '</span><span class="promo-item-qty">' + t.bonusQtyTag + '</span></div><span class="promo-item-price">+150,000' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.maintTotalLabel + '</span><span class="promo-total-val">406,300' + t.won + '</span></div>',
            '      </div>',
            '      <div class="promo-card maint">',
            '        <div class="promo-card-top"><span class="promo-rank">EMERALD</span><span class="promo-tag">' + t.promoMaintTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.premium + '</span><span class="promo-item-qty">1BOX</span></div><span class="promo-item-price">396,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.scalpia + '</span><span class="promo-item-qty">1BOX</span></div><span class="promo-item-price">143,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.mist + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">36,300' + t.won + '</span></div>',
            '          <div class="promo-item bonus-row"><div class="promo-item-left"><span class="promo-item-name">' + t.bonusItemName + '</span><span class="promo-item-qty">' + t.bonusQtyTag + '</span></div><span class="promo-item-price">+300,000' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.maintTotalLabel + '</span><span class="promo-total-val">875,300' + t.won + '</span></div>',
            '      </div>',
            '      <div class="promo-card maint">',
            '        <div class="promo-card-top"><span class="promo-rank">DIAMOND</span><span class="promo-tag">' + t.promoMaintTag + '</span></div>',
            '        <div class="promo-items">',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.premium + '</span><span class="promo-item-qty">2BOX</span></div><span class="promo-item-price">396,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.scalpia + '</span><span class="promo-item-qty">1BOX</span></div><span class="promo-item-price">143,000' + t.won + '</span></div>',
            '          <div class="promo-item"><div class="promo-item-left"><span class="promo-item-name">' + t.items.mist + '</span><span class="promo-item-qty">1EA</span></div><span class="promo-item-price">36,300' + t.won + '</span></div>',
            '          <div class="promo-item bonus-row"><div class="promo-item-left"><span class="promo-item-name">' + t.bonusItemName + '</span><span class="promo-item-qty">' + t.bonusQtyTag + '</span></div><span class="promo-item-price">+750,000' + t.won + '</span></div>',
            '        </div>',
            '        <div class="promo-card-foot"><span class="promo-total-label">' + t.maintTotalLabel + '</span><span class="promo-total-val">1,721,300' + t.won + '</span></div>',
            '      </div>',
            '    </div>',
            '  </div>',
            '</div>',
            '<div class="cp-notes">',
            '  <div class="cp-notes-title">' + t.noteTitle + '</div>',
            '  <ul>' + notesHtml + '</ul>',
            '</div>',
            '</body></html>'
        ].join('');
    }

    function renderCompPlanWindow(win, lang) {
        if (!win || !win.document) return;
        try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}

        win.document.open();
        win.document.write(buildCompPlanHtml(lang));
        win.document.close();

        var btns = win.document.querySelectorAll('.lang-btn');
        btns.forEach(function(btn) {
            btn.addEventListener('click', function() {
                var nextLang = btn.getAttribute('data-lang') || 'ko';
                renderCompPlanWindow(win, nextLang);
            });
        });
    }

    window.openCompensationPlanPopup = function() {
        var win = window.open('', 'COMP_PLAN_HELP', 'width=1140,height=860,resizable=yes,scrollbars=yes');
        if (!win) return;
        var savedLang = 'ko';
        try {
            var stored = localStorage.getItem(LANG_KEY);
            if (stored === 'ja' || stored === 'ko') savedLang = stored;
        } catch (e) {}
        renderCompPlanWindow(win, savedLang);
    };

    console.log('[Cellvia Sim] Compensation Plan Promo Cards (Maint Bonus Sum) Patch Loaded: Version-2.2');
})();
// ============================================================================
// [49] 매출/구독 패널 열기·닫기 및 매출 추가/편집 시 선택 파트너·화면 위치 유지 & ESC 키 페이지 초기화 [Version-2.0]
// ============================================================================
(function initKeepSelectedPartnerAndEscResetPatchV2_0() {
    var keepViewportUntil = 0;
    var savedViewState = null;

    function captureCurrentViewport() {
        savedViewState = {
            memberId: window.currentSelectedId || null,
            panX: window.panX,
            panY: window.panY,
            scale: window.scale
        };
    }

    function restoreSavedViewport() {
        if (!savedViewState) return;
        var wrapper = document.getElementById('tree-wrapper') || document.querySelector('.tree-wrapper');
        if (wrapper && typeof savedViewState.panX === 'number' && typeof savedViewState.panY === 'number') {
            window.panX = savedViewState.panX;
            window.panY = savedViewState.panY;
            window.scale = savedViewState.scale || 0.85;
            wrapper.style.setProperty('transform-origin', '0 0', 'important');
            wrapper.style.setProperty(
                'transform',
                'translate(' + window.panX + 'px, ' + window.panY + 'px) scale(' + window.scale + ')',
                'important'
            );
        }
        if (savedViewState.memberId) {
            window.currentSelectedId = savedViewState.memberId;
            if (typeof window.applyCardHighlights === 'function') {
                window.applyCardHighlights();
            }
        }
    }

    // 1) 패널 열기/닫기 및 매출 저장/삭제 중에는 centerRootNode()가 최상위 파트너로 화면을 튕기지 못하도록 차단
    var origCenterRootNode = window.centerRootNode;
    if (typeof origCenterRootNode === 'function' && !origCenterRootNode._keepViewportWrappedV49) {
        var wrappedCenterRoot = function() {
            if (Date.now() < keepViewportUntil && savedViewState) {
                restoreSavedViewport();
                return;
            }
            return origCenterRootNode.apply(this, arguments);
        };
        wrappedCenterRoot._keepViewportWrappedV49 = true;
        window.centerRootNode = wrappedCenterRoot;
    }

    // 2) 좌측 매출/구독 패널 토글 시 화면 초기화 차단
    function wrapSyncViewportKeepFn(fnName) {
        var origFn = window[fnName];
        if (typeof origFn !== 'function' || origFn._keepViewportWrappedV49) return;

        var wrapped = function() {
            captureCurrentViewport();
            keepViewportUntil = Date.now() + 800;
            return origFn.apply(this, arguments);
        };
        wrapped._keepViewportWrappedV49 = true;
        window[fnName] = wrapped;
    }

    wrapSyncViewportKeepFn('toggleSalesSidebar');
    wrapSyncViewportKeepFn('toggleWidgetGlobal');

    // 3) 매출 추가/수정/삭제 시 선택 파트너 및 화면 위치 유지
    function wrapSalesMutationFn(fnName) {
        var origFn = window[fnName];
        if (typeof origFn !== 'function' || origFn._keepViewportWrappedV49) return;

        var wrapped = async function() {
            captureCurrentViewport();
            keepViewportUntil = Date.now() + 2000;

            try {
                return await origFn.apply(this, arguments);
            } finally {
                if (savedViewState) {
                    keepViewportUntil = Date.now() + 600;
                    restoreSavedViewport();
                    setTimeout(restoreSavedViewport, 180);
                    setTimeout(restoreSavedViewport, 350);
                }
            }
        };
        wrapped._keepViewportWrappedV49 = true;
        window[fnName] = wrapped;
    }

    wrapSalesMutationFn('saveAllMemberSalesToTiDB');
    wrapSalesMutationFn('deleteSaleRecord');
    wrapSalesMutationFn('refreshAfterSalesMutation');

    // 4) ESC 키 입력 시 모든 팝업·선택·검색 해제 및 계보도 초기 상태로 완전 초기화
    window.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape' && e.keyCode !== 27) return;
        if (document.getElementById('bs-auth-login-overlay')) return;

        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') {
            e.stopImmediatePropagation();
        }

        keepViewportUntil = 0;
        savedViewState = null;

        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }

        if (typeof window.closeInstantNavigatorV37 === 'function') {
            window.closeInstantNavigatorV37();
        }
        var lineMoveModal = document.getElementById('bs-line-move-custom-modal-v43');
        if (lineMoveModal) lineMoveModal.remove();

        if (typeof window.resetSimulatorPageToInitialState === 'function') {
            window.resetSimulatorPageToInitialState();
        } else if (typeof window.centerRootNode === 'function') {
            window.currentSelectedId = null;
            window.centerRootNode();
        }
    }, true);

    console.log('[Cellvia Sim] Keep Selected Partner on Sales Toggle/Edit & ESC Full Reset Loaded: Version-2.0');
})();
// ============================================================================
// [50] 실적집계창 품위유지수당 & 당시 직급(Historical Rank) 보정 패치 [Version-2.0]
// - 1) 과거 기수(08-전 등)에 현재 최고 직급(EMERALD)이 덮어씌워지는 문제 해결 -> 실제 당시 직급(DIRECTOR 등) 복원
// - 2) 본인 당기 CV 합산 + 하향 달성 반영하여 품위유지수당 및 수당상세 검증 창 기준 동기화
// ============================================================================
(function initMaintenanceBonusPerfTableFixV2_0() {
    var FALLBACK_MAINT_TIERS = [
        { rank: 'CROWN', level: 10, reqCv: 135000000, amount: 6000000 },
        { rank: 'RED DIAMOND', level: 9, reqCv: 65000000, amount: 4000000 },
        { rank: 'BLUE DIAMOND', level: 8, reqCv: 34000000, amount: 2300000 },
        { rank: 'GREEN DIAMOND', level: 7, reqCv: 19000000, amount: 1400000 },
        { rank: 'DIAMOND', level: 6, reqCv: 10000000, amount: 750000 },
        { rank: 'EMERALD', level: 5, reqCv: 3500000, amount: 300000 },
        { rank: 'DIRECTOR', level: 4, reqCv: 2100000, amount: 150000 }
    ];

    var RANK_LV = {
        'GUEST': 1, 'MEMBER': 2, 'MANIA': 3, 'DIRECTOR': 4, 'EMERALD': 5,
        'DIAMOND': 6, 'GREEN DIAMOND': 7, 'BLUE DIAMOND': 8, 'RED DIAMOND': 9, 'CROWN': 10
    };

    function normNoZero(val) {
        if (!val) return '';
        return String(val).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function getMaintTiers() {
        return FALLBACK_MAINT_TIERS.map(function(t) {
            var dbPol = (window.dbRankMaintenancePolicies && window.dbRankMaintenancePolicies[t.rank]) || null;
            return {
                rank: t.rank,
                level: t.level,
                reqCv: (dbPol && dbPol.reqSmallCv > 0) ? Number(dbPol.reqSmallCv) : t.reqCv,
                amount: (dbPol && dbPol.amount > 0) ? Number(dbPol.amount) : t.amount
            };
        });
    }

    function getMemberPeriodRankMap(actualId) {
        if (!(window.lastAllMembersTeamBonusMap instanceof Map)) return null;
        var map = window.lastAllMembersTeamBonusMap;
        var noZero = normNoZero(actualId);
        var padded = (/^\d+$/.test(noZero) && noZero.length < 3) ? noZero.padStart(3, '0') : noZero;
        return map.get(noZero) || map.get(padded) || map.get(String(actualId).toLowerCase()) || null;
    }

    function applyMaintenanceBonusFix(targetId) {
        if (!Array.isArray(window.perfData) || window.perfData.length === 0) return;

        var effectiveId = targetId || window.currentSelectedId;
        var member = (typeof window.findMemberNode === 'function' && effectiveId) ? window.findMemberNode(effectiveId) : null;
        if (!member) return;

        var actualId = member.id;
        var selfNorm = normNoZero(actualId);
        var allSales = window.allSalesData || window.integrated_sales_history || [];
        var periodRankMap = getMemberPeriodRankMap(actualId);

        // 1) 기수별 본인 당기 CV 집계
        var selfCvByPeriod = {};
        allSales.forEach(function(s) {
            if (!s) return;
            var sNorm = normNoZero(s.member_id || s.memberId || '');
            if (sNorm !== selfNorm) return;
            var rawDate = s.transaction_date || s.sales_date || s.buy_date || s.date || '';
            var pInfo = (typeof window.getPeriodInfoFromDate === 'function') ? window.getPeriodInfoFromDate(rawDate) : null;
            if (!pInfo || !pInfo.sortOrderKey) return;
            var cvVal = (typeof window.parseCommaNumber === 'function')
                ? window.parseCommaNumber(s.cv || s.sales_cv)
                : Number(s.cv || s.sales_cv || 0);
            if (cvVal > 0) {
                selfCvByPeriod[pInfo.sortOrderKey] = (selfCvByPeriod[pInfo.sortOrderKey] || 0) + cvVal;
            }
        });

        var tiers = getMaintTiers();
        var tbody = document.getElementById('perf-table-tbody');
        var trs = tbody ? tbody.querySelectorAll('tr') : [];

        // 2) 각 기수의 실제 당시 직급 복원 및 품위유지수당 재계산
        window.perfData.forEach(function(row, idx) {
            // 실제 기수별 달성 직급 복원 (현재 최고 직급 덮어쓰기 제거)
            if (periodRankMap && periodRankMap[row.sortOrderKey] && periodRankMap[row.sortOrderKey].historicalRank) {
                row.historicalRank = String(periodRankMap[row.sortOrderKey].historicalRank).trim().toUpperCase();
                row.appliedMatchRank = row.historicalRank;
            }

            var histRank = String(row.historicalRank || member.rank || 'GUEST').trim().toUpperCase();
            var maxLv = RANK_LV[histRank] || 1;
            var selfTermCV = selfCvByPeriod[row.sortOrderKey] || 0;
            var recognizedCV = (row.matchedCV || 0) + selfTermCV;
            row.selfTermCV = selfTermCV;

            var matchedTier = null;
            if (maxLv >= 4) {
                for (var i = 0; i < tiers.length; i++) {
                    if (tiers[i].level <= maxLv && recognizedCV >= tiers[i].reqCv) {
                        matchedTier = tiers[i];
                        break;
                    }
                }
            }

            var ownTier = tiers.find(function(t) { return t.rank === histRank; }) || null;
            row.maintAchievedRank = matchedTier ? matchedTier.rank : '';
            row.maintPolicyInfo = {
                reqSmallCv: matchedTier ? matchedTier.reqCv : (ownTier ? ownTier.reqCv : 0),
                amount: matchedTier ? matchedTier.amount : 0
            };

            var newLevelBonus = matchedTier ? matchedTier.amount : 0;
            if (newLevelBonus !== (row.levelBonus || 0)) {
                row.levelBonus = newLevelBonus;

                var tr = trs[idx];
                if (tr && tr.children && tr.children.length >= 18) {
                    tr.children[14].innerHTML = newLevelBonus > 0
                        ? '<span onclick="window.openBonusDetailModal(\'' + actualId + '\', \'' + row.periodLabel + '\', \'' + row.startDate + '\', \'' + row.endDate + '\', \'dignityBonus\')" style="cursor:pointer; text-decoration:underline; color:#60a5fa;">' + newLevelBonus.toLocaleString('ko-KR') + '</span>'
                        : '<span style="color:#6b7280;">0</span>';

                    var totalBonus = (row.directBonus || 0) + (row.teamBonus || 0) + (row.matchingBonus || 0) + (row.levelBonus || 0) + (row.carBonus || 0) + (row.fastPowerBonus || 0);
                    tr.children[17].innerText = totalBonus > 0 ? totalBonus.toLocaleString('ko-KR') : '0';
                }
            }
        });
    }

    var origCalcPerf = window.calculateLocalPerformance;
    if (typeof origCalcPerf === 'function' && !origCalcPerf._maintFixWrappedV50_2) {
        var wrapped = async function(targetId) {
            var res = await origCalcPerf.apply(this, arguments);
            applyMaintenanceBonusFix(targetId);
            return res;
        };
        wrapped._maintFixWrappedV50_2 = true;
        window.calculateLocalPerformance = wrapped;
    }

    console.log('[Cellvia Sim] Maintenance Bonus & Historical Rank Fix Loaded: Version-2.0');
})();
// ============================================================================
// [51] 추천매칭보너스 수동 편집('제외' 포함) DB 저장·조회 및 실적집계표 반영 패치 [Version-2.0]
// ============================================================================
(function initMatchingOverrideApplyPatchV2_0() {
    // 1) DB에서 불러올 때 applied_gen === 0(제외)이 1세대로 바뀌지 않도록 보정
    window.loadMatchingOverridesForTarget = async function(targetId) {
        if (!targetId) return {};
        var normTarget = String(targetId).trim().toUpperCase();
        var localKey = 'bs_matching_overrides_' + normTarget;
        var baseRank = (typeof window.getBaseBusinessRankName === 'function') ? window.getBaseBusinessRankName() : 'GUEST';
        var overrideMap = {};

        try {
            var savedStr = localStorage.getItem(localKey);
            if (savedStr) overrideMap = JSON.parse(savedStr) || {};
        } catch (e) {}

        if (window.API_BASE) {
            try {
                var res = await fetch(window.API_BASE + '/api/matching-overrides?targetId=' + encodeURIComponent(normTarget));
                if (res.ok) {
                    var data = await res.json();
                    if (data && data.ok && Array.isArray(data.rows)) {
                        var dbGrouped = {};
                        data.rows.forEach(function(r) {
                            var pk = r.period_key;
                            if (!dbGrouped[pk]) dbGrouped[pk] = [];
                            var rawGenVal = (r.applied_gen !== undefined && r.applied_gen !== null) ? Number(r.applied_gen) : 1;
                            var rawRateVal = Number(r.applied_rate || 0);
                            var rawAmtVal = Number(r.matching_amount || 0);
                            var rawTeamVal = Number(r.partner_team_bonus || 0);
                            var g = (rawGenVal === 0 || (rawRateVal === 0 && rawAmtVal === 0 && rawTeamVal > 0)) ? 0 : rawGenVal;
                            dbGrouped[pk].push({
                                gen: g,
                                rawGen: (r.raw_gen !== undefined && r.raw_gen !== null) ? Number(r.raw_gen) : (g || 1),
                                genLabel: g > 0 ? (g + '세대') : '제외',
                                member_id: r.partner_member_id,
                                name: r.partner_name || '-',
                                rank: r.partner_hist_rank || baseRank,
                                teamBonus: Number(r.partner_team_bonus || 0),
                                rate: g > 0 ? Number(r.applied_rate || 0) : 0,
                                matchingAmount: g > 0 ? Number(r.matching_amount || 0) : 0,
                                isManualOverride: true
                            });
                        });
                        if (Object.keys(dbGrouped).length > 0) {
                            overrideMap = Object.assign({}, overrideMap, dbGrouped);
                            localStorage.setItem(localKey, JSON.stringify(overrideMap));
                        }
                    }
                }
            } catch (err) {}
        }

        window.cachedMatchingOverrides = window.cachedMatchingOverrides || {};
        window.cachedMatchingOverrides[normTarget] = overrideMap;
        return overrideMap;
    };

    // 2) '제외(0%)' 행(gen === 0)도 함께 저장되도록 saveMatchingOverridesToDB 보정
    window.saveMatchingOverridesToDB = async function() {
        var st = window.matchingEditState;
        if (!st || !st.targetId || !st.periodKey) return;

        var validRows = (st.rows || []).filter(function(r) {
            return String(r.member_id || '').replace(/[^0-9]/g, '').length > 0;
        }).map(function(r) {
            var g = (r.gen !== undefined && r.gen !== null) ? Number(r.gen) : 0;
            return {
                gen: g,
                rawGen: (r.rawGen !== undefined && r.rawGen !== null) ? Number(r.rawGen) : (g || 1),
                genLabel: g > 0 ? (g + '세대') : '제외',
                member_id: r.member_id,
                name: r.name || '-',
                rank: r.rank || 'GUEST',
                teamBonus: Number(r.teamBonus || 0),
                rate: g > 0 ? Number(r.rate || 0) : 0,
                matchingAmount: g > 0 ? Number(r.matchingAmount || 0) : 0,
                isManualOverride: true
            };
        });

        var normTarget = String(st.targetId).trim().toUpperCase();
        var localKey = 'bs_matching_overrides_' + normTarget;

        var savedMap = {};
        try { savedMap = JSON.parse(localStorage.getItem(localKey) || '{}') || {}; } catch (e) {}
        savedMap[st.periodKey] = validRows;
        localStorage.setItem(localKey, JSON.stringify(savedMap));

        window.cachedMatchingOverrides = window.cachedMatchingOverrides || {};
        window.cachedMatchingOverrides[normTarget] = savedMap;

        if (window.API_BASE) {
            try {
                await fetch(window.API_BASE + '/api/matching-overrides', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        target_member_id: normTarget,
                        period_key: st.periodKey,
                        period_label: st.termLabel,
                        rows: validRows
                    })
                });
            } catch (err) {
                console.error('[Version-2.0] 매칭 오버라이드 DB 저장 오류:', err);
            }
        }

        if (typeof window.calculateLocalPerformance === 'function') {
            await window.calculateLocalPerformance(st.targetId);
        }
        alert('✅ [' + st.termLabel + '] 추천매칭보너스 편집 내역이 저장되어 시뮬레이터에 반영되었습니다.');
    };

    // 3) 실적집계표 렌더링 직후 저장된 수동 편집(제외 포함) 내역을 적용하여 테이블 갱신
    async function applySavedMatchingOverridesToPerf(targetId) {
        if (!Array.isArray(window.perfData) || window.perfData.length === 0) return;

        var effectiveId = targetId || window.currentSelectedId;
        var member = (typeof window.findMemberNode === 'function' && effectiveId) ? window.findMemberNode(effectiveId) : null;
        if (!member || !member.id) return;

        var actualId = member.id;
        var normTarget = String(actualId).trim().toUpperCase();
        var overrideMap = await window.loadMatchingOverridesForTarget(normTarget);

        if (!overrideMap || Object.keys(overrideMap).length === 0) return;

        var tbody = document.getElementById('perf-table-tbody');
        var trs = tbody ? tbody.querySelectorAll('tr') : [];

        window.perfData.forEach(function(row, idx) {
            var pk = row.sortOrderKey;
            if (!pk || !Object.prototype.hasOwnProperty.call(overrideMap, pk)) return;

            var autoSum = Number(row.matchingBonus || 0);
            var autoDetails = Array.isArray(row.matchingDetails) ? row.matchingDetails : [];

            var ovRows = Array.isArray(overrideMap[pk]) ? overrideMap[pk] : [];
            var newMatchingSum = 0;
            ovRows.forEach(function(r) {
                if (Number(r.gen || 0) > 0) {
                    newMatchingSum += Number(r.matchingAmount || 0);
                }
            });

            // 자동계산 결과와 실제 차이가 있는지 비교 (금액, 인원, 세대 변경/제외 여부)
            var isModified = (newMatchingSum !== autoSum) || (ovRows.length !== autoDetails.length);
            if (!isModified) {
                var autoKeySet = autoDetails.map(function(d) {
                    return String(d.member_id || '').toUpperCase() + ':' + Number(d.gen || 0);
                }).sort().join('|');
                var ovKeySet = ovRows.map(function(d) {
                    return String(d.member_id || '').toUpperCase() + ':' + Number(d.gen || 0);
                }).sort().join('|');
                isModified = (autoKeySet !== ovKeySet);
            }

            row.matchingDetails = ovRows.map(function(r) { return Object.assign({}, r); });
            row.matchingBonus = newMatchingSum;

            var tr = trs[idx];
            if (tr && tr.children && tr.children.length >= 18) {
                var matchCell = tr.children[13];
                if (isModified) {
                    matchCell.style.background = 'rgba(249, 115, 22, 0.18)';
                    matchCell.style.boxShadow = 'inset 3px 0 0 #f97316';
                    matchCell.title = '추천매칭수당 수동 편집 적용됨';
                    matchCell.innerHTML = '<span onclick="window.openBonusDetailModal(\'' + actualId + '\', \'' + row.periodLabel + '\', \'' + row.startDate + '\', \'' + row.endDate + '\', \'matchBonus\')" style="cursor:pointer; text-decoration:underline; color:#fb923c; font-weight:800;">' + (newMatchingSum > 0 ? newMatchingSum.toLocaleString('ko-KR') : '0') + '</span>';
                } else {
                    matchCell.style.background = '';
                    matchCell.style.boxShadow = '';
                    matchCell.title = '';
                    matchCell.innerHTML = newMatchingSum > 0
                        ? '<span onclick="window.openBonusDetailModal(\'' + actualId + '\', \'' + row.periodLabel + '\', \'' + row.startDate + '\', \'' + row.endDate + '\', \'matchBonus\')" style="cursor:pointer; text-decoration:underline; color:#60a5fa;">' + newMatchingSum.toLocaleString('ko-KR') + '</span>'
                        : '<span onclick="window.openBonusDetailModal(\'' + actualId + '\', \'' + row.periodLabel + '\', \'' + row.startDate + '\', \'' + row.endDate + '\', \'matchBonus\')" style="cursor:pointer; color:#6b7280; text-decoration:underline;">0</span>';
                }

                var totalBonus = (row.directBonus || 0) + (row.teamBonus || 0) + (row.matchingBonus || 0) + (row.levelBonus || 0) + (row.carBonus || 0) + (row.fastPowerBonus || 0);
                tr.children[17].innerText = totalBonus > 0 ? totalBonus.toLocaleString('ko-KR') : '0';
            }
        });
    }

    var origCalcPerf = window.calculateLocalPerformance;
    if (typeof origCalcPerf === 'function' && !origCalcPerf._matchingOverrideWrappedV51_2) {
        var wrapped = async function(targetId) {
            var res = await origCalcPerf.apply(this, arguments);
            await applySavedMatchingOverridesToPerf(targetId);
            return res;
        };
        wrapped._matchingOverrideWrappedV51_2 = true;
        window.calculateLocalPerformance = wrapped;
    }

    console.log('[Cellvia Sim] Matching Bonus Override (제외 저장·조회·반영) Patch Loaded: Version-2.0');
})();
// ============================================================================
// [52] 전체 모달·팝업 + 좌측/하단 슬라이드 메뉴 통합 레이어(z-index) 최상단 관리 패치 [Version-3.0]
// - 보너스 상세, 보상플랜 요약표, 매출기간검색, 내비게이터, 좌측(#salesWidget), 하단(#perfWidget) 모두 통합 관리
// - 기존 하드코딩된 z-index(2147483600 등) 충돌을 제거하고, 클릭하거나 새로 연 창을 무조건 최상단으로 배치
// ============================================================================
(function initUnifiedModalZIndexManagerV3_0() {
    window._bsGlobalModalZIndex = 1000300;

    var LAYER_SELECTOR = [
        '#salesWidget',
        '#perfWidget',
        '#filterWidget',
        '#bonusDetailModal',
        '#memberEditModal',
        '#addPartnerModal',
        '#partnerModal',
        '#bizNavModal',
        '.bs-modal-wrap-v36',
        '.bs-inpage-modal-wrap-v29',
        '#bs-root-switch-modal-overlay',
        '#bs-duplicate-partner-modal',
        '#bs-line-move-custom-modal-v43'
    ].join(', ');

    // 기존 고정 z-index(!important) 충돌 스타일 제거
    var oldFrontStyle = document.getElementById('widget-front-layer-style');
    if (oldFrontStyle) oldFrontStyle.remove();

    window.bringModalToFrontV52 = function(el) {
        if (!el || el.id === 'bs-auth-login-overlay') return;
        el.classList.remove('is-front-widget', 'is-back-widget');
        window._bsGlobalModalZIndex += 1;
        el.style.setProperty('z-index', String(window._bsGlobalModalZIndex), 'important');
    };

    // 기존 bringWidgetToFront가 2147483600을 덮어쓰지 않도록 통합 함수로 위임
    window.bringWidgetToFront = function(activeEl) {
        if (activeEl) window.bringModalToFrontV52(activeEl);
    };

    // 모든 관리 대상 요소의 비정상 고순위 z-index 정규화 + iframe 클릭 감지 상시 유지
    function syncAllLayersAndIframes() {
        var els = document.querySelectorAll(LAYER_SELECTOR);
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            el.classList.remove('is-front-widget', 'is-back-widget');

            if (window.getComputedStyle(el).display === 'none') continue;

            var curZ = parseInt(window.getComputedStyle(el).zIndex || '0', 10);
            if (curZ > window._bsGlobalModalZIndex) {
                window.bringModalToFrontV52(el);
            }

            var ifr = el.querySelector('iframe');
            if (!ifr) continue;
            try {
                var iDoc = ifr.contentDocument || (ifr.contentWindow && ifr.contentWindow.document);
                if (iDoc && !iDoc._bsZIndexBoundV52_3) {
                    iDoc._bsZIndexBoundV52_3 = true;
                    (function(targetEl) {
                        var bringUp = function() {
                            window.bringModalToFrontV52(targetEl);
                        };
                        iDoc.addEventListener('pointerdown', bringUp, true);
                        iDoc.addEventListener('mousedown', bringUp, true);
                    })(el);
                }
            } catch (e) {}
        }
    }

    // 1) 모달창 또는 좌측/하단 슬라이드 메뉴의 헤더·본문 클릭 시 즉시 최상단 이동
    function handleMainDocPointer(e) {
        if (!e.target || typeof e.target.closest !== 'function') return;
        var targetLayer = e.target.closest(LAYER_SELECTOR);
        if (targetLayer) {
            window.bringModalToFrontV52(targetLayer);
        }
    }
    window.addEventListener('pointerdown', handleMainDocPointer, true);
    window.addEventListener('mousedown', handleMainDocPointer, true);

    // 2) iframe 내부 클릭으로 메인 window가 blur될 때 해당 모달창 최상단 이동
    window.addEventListener('blur', function() {
        setTimeout(function() {
            var active = document.activeElement;
            if (active && active.tagName === 'IFRAME' && typeof active.closest === 'function') {
                var targetLayer = active.closest(LAYER_SELECTOR);
                if (targetLayer) window.bringModalToFrontV52(targetLayer);
            }
        }, 0);
    });

    // 3) 새로 열리거나 생성되는 모달·패널 자동 최상단 이동
    var observer = new MutationObserver(function(mutations) {
        mutations.forEach(function(m) {
            if (m.type === 'childList' && m.addedNodes) {
                m.addedNodes.forEach(function(node) {
                    if (!node || node.nodeType !== 1) return;
                    if (node.id === 'widget-front-layer-style') {
                        node.remove();
                        return;
                    }
                    if (node.matches && node.matches(LAYER_SELECTOR)) {
                        window.bringModalToFrontV52(node);
                        setTimeout(syncAllLayersAndIframes, 50);
                    }
                });
            } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
                var el = m.target;
                if (el.matches && el.matches(LAYER_SELECTOR)) {
                    var isVisible = window.getComputedStyle(el).display !== 'none' && !el.classList.contains('closed');
                    if (isVisible && el.dataset.bsLastVisibleV52 !== '1') {
                        el.dataset.bsLastVisibleV52 = '1';
                        window.bringModalToFrontV52(el);
                        setTimeout(syncAllLayersAndIframes, 50);
                    } else if (!isVisible) {
                        el.dataset.bsLastVisibleV52 = '0';
                    }
                }
            }
        });
    });

    if (document.body) {
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class']
        });
    }

    // 4) 보너스 상세 모달 오픈 시 하단 실적표(#perfWidget)보다 확실히 위로 배치
    var origOpenBonus = window.openBonusDetailModal;
    if (typeof origOpenBonus === 'function' && !origOpenBonus._zIndexWrappedV52) {
        var wrappedOpenBonus = function() {
            var res = origOpenBonus.apply(this, arguments);
            var modal = document.getElementById('bonusDetailModal');
            if (modal) window.bringModalToFrontV52(modal);
            return res;
        };
        wrappedOpenBonus._zIndexWrappedV52 = true;
        window.openBonusDetailModal = wrappedOpenBonus;
    }

    setInterval(syncAllLayersAndIframes, 400);
    setTimeout(syncAllLayersAndIframes, 100);

    console.log('[Cellvia Sim] Unified Modal & Slide-Menu Z-Index Manager Loaded: Version-3.0');
})();
// ============================================================================
// [53] 보너스 상세 산출 검증 모달창 수정·편집 행 오렌지색 마킹 패치 [Version-1.0]
// - 자동계산 스냅샷과 비교하여 세대 변경('편집'), 제외('제외'), 신규 추가('추가')된 행에
//   오렌지색 배경·좌측 표시선·배지를 표시하여 편집 내역을 한눈에 식별
// ============================================================================
(function initBonusModalEditedRowMarkingV1_0() {
    window._bsAutoMatchingSnapshot = window._bsAutoMatchingSnapshot || {};

    function normId(val) {
        return String(val || '').trim().toUpperCase();
    }

    // 1) 자동계산 직후 기수별 원본 세대 스냅샷 저장
    var origCalcMatching = window.calculateMatchingBonusForTarget;
    if (typeof origCalcMatching === 'function' && !origCalcMatching._snapshotWrappedV53) {
        var wrappedCalcMatching = function(targetMember, periodMap) {
            var res = origCalcMatching.apply(this, arguments);
            if (targetMember && targetMember.id && periodMap) {
                var tKey = normId(targetMember.id);
                window._bsAutoMatchingSnapshot[tKey] = window._bsAutoMatchingSnapshot[tKey] || {};
                Object.keys(periodMap).forEach(function(pk) {
                    var list = (periodMap[pk] && Array.isArray(periodMap[pk].matchingDetails)) ? periodMap[pk].matchingDetails : [];
                    var snap = {};
                    list.forEach(function(item) {
                        snap[normId(item.member_id)] = Number(item.gen || 0);
                    });
                    window._bsAutoMatchingSnapshot[tKey][pk] = snap;
                });
            }
            return res;
        };
        wrappedCalcMatching._snapshotWrappedV53 = true;
        window.calculateMatchingBonusForTarget = wrappedCalcMatching;
    }

    // 2) 모달 테이블 렌더링 직후 수정·제외·추가된 행에 오렌지색 마킹 적용
    var origRenderTable = window.renderMatchingEditorTable;
    if (typeof origRenderTable === 'function' && !origRenderTable._markWrappedV53) {
        var wrappedRenderTable = function() {
            var res = origRenderTable.apply(this, arguments);

            var st = window.matchingEditState;
            var tbody = document.getElementById('b-detail-tbody');
            if (!st || !tbody || !Array.isArray(st.rows) || st.rows.length === 0) return res;

            var tKey = normId(st.targetId);
            var periodSnap = (window._bsAutoMatchingSnapshot[tKey] && window._bsAutoMatchingSnapshot[tKey][st.periodKey]) || null;
            var trs = tbody.querySelectorAll('tr');

            st.rows.forEach(function(item, idx) {
                var tr = trs[idx];
                if (!tr || !tr.children || tr.children.length < 8) return;

                var mKey = normId(item.member_id);
                var curGen = Number(item.gen || 0);
                var hasAuto = periodSnap && Object.prototype.hasOwnProperty.call(periodSnap, mKey);
                var autoGen = hasAuto ? periodSnap[mKey] : null;

                var markType = '';
                if (item.isNewRow || (periodSnap && mKey.replace(/[^0-9]/g, '').length > 0 && !hasAuto)) {
                    markType = '추가';
                } else if (curGen === 0) {
                    markType = '제외';
                } else if (hasAuto && curGen !== autoGen) {
                    markType = '편집';
                }

                if (markType) {
                    tr.style.background = 'rgba(249, 115, 22, 0.16)';
                    tr.style.boxShadow = 'inset 3px 0 0 #f97316';
                    if (curGen === 0) tr.style.opacity = '0.78';

                    var badgeColor = markType === '제외' ? '#ef4444' : '#f97316';
                    var badgeBg = markType === '제외' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(249, 115, 22, 0.22)';
                    var firstTd = tr.children[0];
                    if (firstTd && !firstTd.querySelector('.bs-row-edit-badge-v53')) {
                        var badge = document.createElement('div');
                        badge.className = 'bs-row-edit-badge-v53';
                        badge.style.cssText = 'display:inline-block; margin-top:3px; padding:1px 6px; border-radius:3px; font-size:9.5px; font-weight:800; color:' + badgeColor + '; background:' + badgeBg + '; border:1px solid ' + badgeColor + ';';
                        badge.innerText = markType;
                        firstTd.appendChild(badge);
                    }
                }
            });

            return res;
        };
        wrappedRenderTable._markWrappedV53 = true;
        window.renderMatchingEditorTable = wrappedRenderTable;
    }

    console.log('[Cellvia Sim] Bonus Detail Modal Edited Row Marking Loaded: Version-1.0');
})();
// ============================================================================
// [54] 내비게이터 디렉터 이상 품위유지 하향달성 순차 기준 적용 패치 [Version-1.0]
// - DIRECTOR -> EMERALD -> DIAMOND ... 본인 직급 순으로 미달성된 하위 단계를 먼저 목표로 표시
// - 하위 단계 달성 시 다음 단계(본인 직급 방향)를 목표 기준 및 달성률로 자동 전환
// ============================================================================
(function initNavigatorStepwiseMaintPatchV1_0() {
    var MAINT_TIERS_ASC = [
        { rank: 'DIRECTOR', level: 4, cv: 2100000 },
        { rank: 'EMERALD', level: 5, cv: 3500000 },
        { rank: 'DIAMOND', level: 6, cv: 10000000 },
        { rank: 'GREEN DIAMOND', level: 7, cv: 19000000 },
        { rank: 'BLUE DIAMOND', level: 8, cv: 34000000 },
        { rank: 'RED DIAMOND', level: 9, cv: 65000000 },
        { rank: 'CROWN', level: 10, cv: 135000000 }
    ];

    var RANK_LEVEL = {
        'DIRECTOR': 4, 'EMERALD': 5, 'DIAMOND': 6,
        'GREEN DIAMOND': 7, 'BLUE DIAMOND': 8, 'RED DIAMOND': 9, 'CROWN': 10
    };

    function parseNum(str) {
        var n = Number(String(str || '').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function applyStepwiseMaintToNavigatorDOM() {
        var navBody = document.getElementById('bizNavBody');
        if (!navBody) return;

        var maintBox = navBody.lastElementChild;
        if (!maintBox || String(maintBox.innerText || '').indexOf('품위유지 등급 달성 현황') === -1) return;

        var headerRow = maintBox.children[0];
        var gridRow = maintBox.children[2];
        if (!headerRow || !gridRow || gridRow.children.length < 3) return;

        // 1) 현재 직급 추출
        var titleEl = headerRow.children[0];
        var titleMatch = String(titleEl ? titleEl.innerText : '').match(/^\[([^\]]+)\]/);
        if (!titleMatch || !titleMatch[1]) return;

        var currRank = titleMatch[1].trim().toUpperCase();
        var currLevel = RANK_LEVEL[currRank] || 0;
        if (currLevel < 4) return; // DIRECTOR 미만은 적용 제외

        // 2) 해당기수 인정 소실적 CV 추출
        var recognizedBox = gridRow.children[1];
        var recognizedCV = recognizedBox && recognizedBox.children[1] ? parseNum(recognizedBox.children[1].innerText) : 0;

        // 3) 본인 직급 이하의 품위유지 단계를 낮은 순(DIRECTOR -> ... -> currRank)으로 순차 평가
        var eligibleTiers = MAINT_TIERS_ASC.filter(function(t) { return t.level <= currLevel; });
        var targetTier = eligibleTiers[eligibleTiers.length - 1];
        var achievedTier = null;

        for (var i = 0; i < eligibleTiers.length; i++) {
            if (recognizedCV >= eligibleTiers[i].cv) {
                achievedTier = eligibleTiers[i];
            } else {
                targetTier = eligibleTiers[i];
                break;
            }
        }

        var isOwnRankAchieved = Boolean(achievedTier && achievedTier.rank === currRank);
        var targetCV = targetTier.cv;
        var stepPct = targetCV > 0 ? Math.floor((recognizedCV / targetCV) * 100) : 0;
        var stepShortage = Math.max(0, targetCV - recognizedCV);

        // 4) 상단 상태 라벨 및 달성률 배지 갱신
        var statusWrap = headerRow.children[1];
        if (statusWrap && statusWrap.children.length >= 2) {
            var statusSpan = statusWrap.children[0];
            var pctSpan = statusWrap.children[1];

            if (isOwnRankAchieved) {
                statusSpan.style.color = '#10b981';
                statusSpan.innerText = '✓ ' + currRank + ' 유지 달성';
            } else if (achievedTier) {
                statusSpan.style.color = '#fbbf24';
                statusSpan.innerText = achievedTier.rank + ' 달성 ✓ ➔ ' + targetTier.rank + ' 도전';
            } else if (targetTier.rank !== currRank) {
                statusSpan.style.color = '#f87171';
                statusSpan.innerText = '하향 기준: ' + targetTier.rank + ' 미달성';
            } else {
                statusSpan.style.color = '#f87171';
                statusSpan.innerText = '미달성';
            }

            pctSpan.innerText = targetTier.rank + ' 달성률: ' + stepPct + '%';
        }

        // 5) 좌측 박스(유지 기준 CV) 갱신
        var reqBox = gridRow.children[0];
        if (reqBox && reqBox.children.length >= 2) {
            var isDownwardTarget = (targetTier.rank !== currRank);
            reqBox.children[0].innerText = '[' + targetTier.rank + '] 유지 기준 CV' + (isDownwardTarget ? ' (하향)' : '');
            reqBox.children[1].innerText = targetCV.toLocaleString('ko-KR') + ' CV';
        }

        // 6) 우측 박스(품위유지 부족분 CV) 갱신
        var shortBox = gridRow.children[2];
        if (shortBox && shortBox.children.length >= 2) {
            shortBox.children[0].innerText = '[' + targetTier.rank + '] 부족분 CV';
            if (stepShortage > 0) {
                shortBox.children[1].style.color = '#f87171';
                shortBox.children[1].innerText = '-' + stepShortage.toLocaleString('ko-KR') + ' CV';
            } else {
                shortBox.children[1].style.color = '#10b981';
                shortBox.children[1].innerText = '✓ 달성 완료';
            }
        }
    }

    var origOpenNav = window.openInstantNavigatorV37;
    if (typeof origOpenNav === 'function' && !origOpenNav._stepwiseMaintWrappedV54) {
        var wrappedOpenNav = function() {
            var res = origOpenNav.apply(this, arguments);
            applyStepwiseMaintToNavigatorDOM();
            return res;
        };
        wrappedOpenNav._stepwiseMaintWrappedV54 = true;
        window.openInstantNavigatorV37 = wrappedOpenNav;
        window.openBusinessNavigatorModal = wrappedOpenNav;
        window.renderBusinessNavigator = wrappedOpenNav;
    }

    console.log('[Cellvia Sim] Navigator Stepwise Downward Maintenance Patch Loaded: Version-1.0');
})();
// ============================================================================
// [55] 👤 시뮬레이터 이용자 관리(신규 이용자 추가·조회·삭제) 모달 UI 패치 [Version-1.0]
// ============================================================================
(function initSimUserManagementModalV1_0() {
    window.openUserManageModal = async function() {
        var existing = document.getElementById('bs-user-manage-modal');
        if (existing) existing.remove();

        var overlay = document.createElement('div');
        overlay.id = 'bs-user-manage-modal';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.68); backdrop-filter:blur(2px); z-index:2147483640; display:flex; align-items:center; justify-content:center; padding:16px;';

        overlay.innerHTML = [
            '<div onclick="event.stopPropagation()" style="width:520px; max-width:95vw; max-height:86vh; background:#111827; border:1.5px solid #3b82f6; border-radius:12px; box-shadow:0 25px 60px rgba(0,0,0,0.9); display:flex; flex-direction:column; overflow:hidden; color:#f8fafc;">',
            '  <div style="height:44px; background:#1e293b; border-bottom:1px solid #334155; display:flex; align-items:center; justify-content:space-between; padding:0 16px;">',
            '    <strong style="font-size:14px; color:#60a5fa;">👤 시뮬레이터 이용자 관리</strong>',
            '    <button type="button" id="bs-um-close" style="background:#334155; border:1px solid #475569; color:#e2e8f0; border-radius:5px; padding:3px 9px; font-size:11.5px; font-weight:700; cursor:pointer;">닫기 ✕</button>',
            '  </div>',
            '  <div style="padding:14px 16px; border-bottom:1px solid #1f2937; background:#0f172a;">',
            '    <div style="font-size:12px; font-weight:700; color:#94a3b8; margin-bottom:8px;">+ 새 이용자 등록</div>',
            '    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">',
            '      <input type="text" id="bs-um-username" placeholder="로그인 아이디 (ID)" autocomplete="off" style="padding:8px 10px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:12px; outline:none;">',
            '      <input type="password" id="bs-um-password" placeholder="비밀번호 (4자리 이상)" autocomplete="new-password" style="padding:8px 10px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:12px; outline:none;">',
            '    </div>',
            '    <div style="display:flex; gap:8px;">',
            '      <input type="text" id="bs-um-name" placeholder="이용자 이름 (선택)" style="flex:1; padding:8px 10px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:12px; outline:none;">',
            '      <select id="bs-um-role" style="width:96px; padding:8px; background:#111827; border:1px solid #4b5563; border-radius:6px; color:#fff; font-size:12px;">',
            '        <option value="user">일반</option>',
            '        <option value="admin">관리자</option>',
            '      </select>',
            '      <button type="button" id="bs-um-add-btn" style="padding:8px 14px; background:#2563eb; border:1px solid #60a5fa; color:#fff; border-radius:6px; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;">이용자 추가</button>',
            '    </div>',
            '    <div id="bs-um-msg" style="margin-top:6px; font-size:11.5px; font-weight:700; display:none;"></div>',
            '  </div>',
            '  <div style="padding:12px 16px; overflow-y:auto; flex:1;">',
            '    <table style="width:100%; border-collapse:collapse; font-size:12px;">',
            '      <thead><tr style="background:#1e293b; color:#94a3b8; border-bottom:1px solid #334155;">',
            '        <th style="padding:7px 6px; text-align:left;">아이디</th>',
            '        <th style="padding:7px 6px; text-align:left;">이름</th>',
            '        <th style="padding:7px 6px; text-align:center;">권한</th>',
            '        <th style="padding:7px 6px; text-align:center;">등록일</th>',
            '        <th style="padding:7px 6px; text-align:center;">관리</th>',
            '      </tr></thead>',
            '      <tbody id="bs-um-tbody"><tr><td colspan="5" style="padding:20px; text-align:center; color:#64748b;">목록을 불러오는 중...</td></tr></tbody>',
            '    </table>',
            '  </div>',
            '</div>'
        ].join('');

        overlay.addEventListener('click', function() { overlay.remove(); });
        document.body.appendChild(overlay);

        var msgEl = document.getElementById('bs-um-msg');
        function showMsg(text, isErr) {
            msgEl.style.display = 'block';
            msgEl.style.color = isErr ? '#f87171' : '#34d399';
            msgEl.innerText = text;
        }

        async function loadUsersList() {
            var tbody = document.getElementById('bs-um-tbody');
            if (!tbody) return;
            try {
                var res = await fetch(window.API_BASE + '/api/users');
                var data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.error || '조회 실패');
                var list = data.users || [];
                if (list.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="5" style="padding:20px; text-align:center; color:#64748b;">등록된 이용자가 없습니다.</td></tr>';
                    return;
                }
                tbody.innerHTML = list.map(function(u) {
                    var dateStr = u.created_at ? String(u.created_at).slice(0, 10) : '-';
                    var roleBadge = u.role === 'admin'
                        ? '<span style="background:rgba(37,99,235,0.25); color:#60a5fa; border:1px solid #3b82f6; padding:1px 6px; border-radius:4px; font-size:10.5px; font-weight:700;">관리자</span>'
                        : '<span style="background:#1e293b; color:#94a3b8; border:1px solid #334155; padding:1px 6px; border-radius:4px; font-size:10.5px;">일반</span>';
                    return [
                        '<tr style="border-bottom:1px solid #1f2937;">',
                        '  <td style="padding:8px 6px; font-weight:700; color:#fff;">' + u.username + '</td>',
                        '  <td style="padding:8px 6px; color:#cbd5e1;">' + (u.display_name || '-') + '</td>',
                        '  <td style="padding:8px 6px; text-align:center;">' + roleBadge + '</td>',
                        '  <td style="padding:8px 6px; text-align:center; color:#94a3b8; font-family:monospace;">' + dateStr + '</td>',
                        '  <td style="padding:8px 6px; text-align:center; white-space:nowrap;">' +
                        '    <button type="button" class="bs-um-pw" data-uid="' + u.id + '" data-uname="' + u.username + '" style="background:rgba(37,99,235,0.2); border:1px solid #3b82f6; color:#93c5fd; border-radius:4px; padding:2px 7px; font-size:11px; cursor:pointer; margin-right:4px;">비번변경</button>' +
                        '    <button type="button" class="bs-um-del" data-uid="' + u.id + '" data-uname="' + u.username + '" style="background:rgba(239,68,68,0.18); border:1px solid #ef4444; color:#fca5a5; border-radius:4px; padding:2px 7px; font-size:11px; cursor:pointer;">삭제</button>' +
                        '  </td>',
                        '</tr>'
                    ].join('');
                }).join('');

                tbody.querySelectorAll('.bs-um-del').forEach(function(btn) {
                    btn.onclick = async function() {
                        var uid = btn.getAttribute('data-uid');
                        var uname = btn.getAttribute('data-uname');
                        if (!confirm('이용자 "' + uname + '" 계정을 삭제하시겠습니까?')) return;
                        var dRes = await fetch(window.API_BASE + '/api/users/' + encodeURIComponent(uid), { method: 'DELETE' });
                        var dData = await dRes.json();
                        if (!dRes.ok || !dData.success) {
                            showMsg(dData.message || '삭제 실패', true);
                            return;
                        }
                        showMsg('✓ 이용자 "' + uname + '" 삭제 완료', false);
                        loadUsersList();
                    };
                });
            } catch (err) {
                tbody.innerHTML = '<tr><td colspan="5" style="padding:20px; text-align:center; color:#f87171;">목록 조회 오류: ' + err.message + '</td></tr>';
            }
        }

        document.getElementById('bs-um-close').onclick = function() { overlay.remove(); };
        document.getElementById('bs-um-add-btn').onclick = async function() {
            var username = document.getElementById('bs-um-username').value.trim();
            var password = document.getElementById('bs-um-password').value.trim();
            var display_name = document.getElementById('bs-um-name').value.trim();
            var role = document.getElementById('bs-um-role').value;

            if (!username || !password) {
                showMsg('아이디와 비밀번호를 모두 입력해 주세요.', true);
                return;
            }
            try {
                var res = await fetch(window.API_BASE + '/api/users', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: username, password: password, display_name: display_name, role: role })
                });
                var data = await res.json();
                if (!res.ok || !data.success) {
                    showMsg(data.message || '등록 실패', true);
                    return;
                }
                document.getElementById('bs-um-username').value = '';
                document.getElementById('bs-um-password').value = '';
                document.getElementById('bs-um-name').value = '';
                showMsg('✓ 새 이용자 "' + username + '" 등록 완료!', false);
                loadUsersList();
            } catch (err) {
                showMsg('서버 통신 오류: ' + err.message, true);
            }
        };

        loadUsersList();
    };

    // 우측 세로 슬라이드 독에 [이용자 관리] 아이콘 자동 장착
    function mountUserManageDockButton() {
        var tray = document.getElementById('bsBodyVerticalSlideTray');
        if (!tray || document.getElementById('bsVDockUserManageBtn')) return;

        var btn = document.createElement('button');
        btn.id = 'bsVDockUserManageBtn';
        btn.type = 'button';
        btn.className = 'bs-vdock-icon-btn';
        btn.title = '시뮬레이터 이용자 관리 (새 이용자 추가)';
        btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>';
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            window.openUserManageModal();
        });
        tray.appendChild(btn);
    }

    setInterval(mountUserManageDockButton, 600);
    setTimeout(mountUserManageDockButton, 200);
    console.log('[Cellvia Sim] User Management Modal Patch Loaded: Version-1.0');
})();
// ============================================================================
// [56] 우측 세로 슬라이드 독에 로그아웃 버튼 장착 패치 [Version-1.0]
// ============================================================================
(function initDockLogoutButtonPatchV1_0() {
    function mountLogoutDockBtn() {
        var tray = document.getElementById('bsBodyVerticalSlideTray');
        if (!tray || document.getElementById('bsVDockLogoutBtn')) return;

        var btn = document.createElement('button');
        btn.id = 'bsVDockLogoutBtn';
        btn.type = 'button';
        btn.className = 'bs-vdock-icon-btn';
        btn.title = '로그아웃';
        btn.style.setProperty('color', '#f87171', 'important');
        btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>';
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (typeof window.logoutSimulator === 'function') {
                window.logoutSimulator();
            }
        });
        tray.appendChild(btn);
    }

    setInterval(mountLogoutDockBtn, 600);
    setTimeout(mountLogoutDockBtn, 200);
})();
// ============================================================================
// [57] 📧 배지 파트너 리포트 지정일 자동 메일 발송 설정 UI 패치 [Version-1.0]
// - 표시설정(톱니바퀴)의 배지 달성률 기준(%) 자동 연동 + 지정일/매월 반복 예약 + 즉시 테스트 발송
// ============================================================================
(function initBadgeReportMailModalV1_0() {
    // 표시설정(톱니바퀴)에서 저장된 배지 달성률 기준(%) 자동 읽기
    function readDisplaySettingsBadgeThreshold() {
        var promoPct = 50;
        var maintPct = 50;
        try {
            var keys = Object.keys(localStorage);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (/badge|display|setting|promo|maint/i.test(k)) {
                    var raw = localStorage.getItem(k);
                    if (!raw) continue;
                    if (/^\d+$/.test(raw.trim())) {
                        var num = parseInt(raw.trim(), 10);
                        if (/maint|유지/i.test(k)) maintPct = num;
                        else if (/promo|승급|badge/i.test(k)) promoPct = num;
                    } else if (raw.trim().startsWith('{')) {
                        var obj = JSON.parse(raw);
                        if (typeof obj.promoThreshold === 'number') promoPct = obj.promoThreshold;
                        if (typeof obj.maintThreshold === 'number') maintPct = obj.maintThreshold;
                        if (typeof obj.badgeMinPct === 'number') { promoPct = obj.badgeMinPct; maintPct = obj.badgeMinPct; }
                        if (typeof obj.minBadgePercent === 'number') { promoPct = obj.minBadgePercent; maintPct = obj.minBadgePercent; }
                    }
                }
            }
        } catch (e) {}
        return { promoPct: promoPct, maintPct: maintPct };
    }

    window.openBadgeReportMailModal = async function() {
        var existing = document.getElementById('bs-badge-mail-modal');
        if (existing) existing.remove();

        var localPct = readDisplaySettingsBadgeThreshold();
        var todayIso = new Date().toISOString().slice(0, 10);

        var overlay = document.createElement('div');
        overlay.id = 'bs-badge-mail-modal';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.68); backdrop-filter:blur(2px); z-index:2147483640; display:flex; align-items:center; justify-content:center; padding:16px;';

        overlay.innerHTML = [
            '<div onclick="event.stopPropagation()" style="width:500px; max-width:95vw; background:#111827; border:1.5px solid #10b981; border-radius:12px; box-shadow:0 25px 60px rgba(0,0,0,0.9); overflow:hidden; color:#f8fafc;">',
            '  <div style="height:44px; background:#1e293b; border-bottom:1px solid #334155; display:flex; align-items:center; justify-content:space-between; padding:0 16px;">',
            '    <strong style="font-size:14px; color:#34d399;">📧 배지 파트너 리포트 자동 메일 발송</strong>',
            '    <button type="button" id="bs-bm-close" style="background:#334155; border:1px solid #475569; color:#e2e8f0; border-radius:5px; padding:3px 9px; font-size:11.5px; font-weight:700; cursor:pointer;">닫기 ✕</button>',
            '  </div>',
            '  <div style="padding:16px; display:flex; flex-direction:column; gap:12px; font-size:12.5px;">',
            '    <div id="bs-bm-smtp-warn" style="display:none; padding:8px 10px; background:rgba(239,68,68,0.16); border:1px solid #ef4444; border-radius:6px; color:#fca5a5; font-size:11.5px;">⚠️ 백엔드 .env에 SMTP_USER / SMTP_PASS 설정이 필요합니다.</div>',
            '    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:700; color:#e2e8f0;">',
            '      <input type="checkbox" id="bs-bm-enabled" style="width:16px; height:16px; accent-color:#10b981;">',
            '      <span>지정일 자동 메일 발송 활성화</span>',
            '    </label>',
            '    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">',
            '      <div>',
            '        <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">발송 주기</div>',
            '        <select id="bs-bm-type" style="width:100%; padding:8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fff;">',
            '          <option value="specific">특정 지정일 (1회)</option>',
            '          <option value="monthly">매월 지정일 반복</option>',
            '        </select>',
            '      </div>',
            '      <div>',
            '        <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">발송 시각 (24시간제)</div>',
            '        <input type="time" id="bs-bm-time" value="09:00" style="width:100%; padding:7px 8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fff;">',
            '      </div>',
            '    </div>',
            '    <div id="bs-bm-date-wrap">',
            '      <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">발송 지정일 (YYYY-MM-DD)</div>',
            '      <input type="date" id="bs-bm-date" value="' + todayIso + '" style="width:100%; padding:8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fff;">',
            '    </div>',
            '    <div id="bs-bm-monthly-wrap" style="display:none;">',
            '      <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">매월 발송일 (쉼표로 복수 입력, 예: 14, 28)</div>',
            '      <input type="text" id="bs-bm-monthly" value="14,28" placeholder="예: 14,28" style="width:100%; padding:8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fff;">',
            '    </div>',
            '    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">',
            '      <div>',
            '        <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">승급 배지 기준 (%)</div>',
            '        <input type="number" id="bs-bm-promo-pct" min="1" max="100" value="' + localPct.promoPct + '" style="width:100%; padding:8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fbbf24; font-weight:700;">',
            '      </div>',
            '      <div>',
            '        <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">품위유지 배지 기준 (%)</div>',
            '        <input type="number" id="bs-bm-maint-pct" min="1" max="100" value="' + localPct.maintPct + '" style="width:100%; padding:8px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#34d399; font-weight:700;">',
            '      </div>',
            '    </div>',
            '    <div>',
            '      <div style="color:#94a3b8; font-size:11px; margin-bottom:4px;">수신 이메일 (여러 명은 쉼표 , 로 구분)</div>',
            '      <input type="text" id="bs-bm-email" placeholder="example@gmail.com, manager@company.com" style="width:100%; padding:8px 10px; background:#0f172a; border:1px solid #4b5563; border-radius:6px; color:#fff;">',
            '    </div>',
            '    <div id="bs-bm-msg" style="font-size:11.5px; font-weight:700; display:none;"></div>',
            '    <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:4px;">',
            '      <button type="button" id="bs-bm-test-btn" style="padding:8px 14px; background:#1e293b; border:1px solid #60a5fa; color:#93c5fd; border-radius:6px; font-size:12px; font-weight:800; cursor:pointer;">📨 지금 테스트 발송</button>',
            '      <button type="button" id="bs-bm-save-btn" style="padding:8px 16px; background:#059669; border:1px solid #34d399; color:#fff; border-radius:6px; font-size:12px; font-weight:800; cursor:pointer;">💾 예약 설정 저장</button>',
            '    </div>',
            '  </div>',
            '</div>'
        ].join('');

        overlay.addEventListener('click', function() { overlay.remove(); });
        document.body.appendChild(overlay);

        var typeEl = document.getElementById('bs-bm-type');
        var dateWrap = document.getElementById('bs-bm-date-wrap');
        var monthlyWrap = document.getElementById('bs-bm-monthly-wrap');
        var msgEl = document.getElementById('bs-bm-msg');

        function toggleTypeUI() {
            var isMonthly = typeEl.value === 'monthly';
            dateWrap.style.display = isMonthly ? 'none' : 'block';
            monthlyWrap.style.display = isMonthly ? 'block' : 'none';
        }
        typeEl.addEventListener('change', toggleTypeUI);

        function showMsg(text, isErr) {
            msgEl.style.display = 'block';
            msgEl.style.color = isErr ? '#f87171' : '#34d399';
            msgEl.innerText = text;
        }

        function collectPayload() {
            return {
                enabled: document.getElementById('bs-bm-enabled').checked,
                schedule_type: typeEl.value,
                send_date: document.getElementById('bs-bm-date').value,
                monthly_days: document.getElementById('bs-bm-monthly').value.trim(),
                send_time: document.getElementById('bs-bm-time').value || '09:00',
                recipient_email: document.getElementById('bs-bm-email').value.trim(),
                promo_min_pct: Number(document.getElementById('bs-bm-promo-pct').value || 50),
                maint_min_pct: Number(document.getElementById('bs-bm-maint-pct').value || 50)
            };
        }

        // 기존 저장된 예약 설정 불러오기
        try {
            var res = await fetch(window.API_BASE + '/api/report/badge-schedule');
            var data = await res.json();
            if (res.ok && data.success) {
                if (!data.smtpConfigured) {
                    document.getElementById('bs-bm-smtp-warn').style.display = 'block';
                }
                var c = data.config || {};
                document.getElementById('bs-bm-enabled').checked = Boolean(c.enabled);
                if (c.schedule_type) typeEl.value = c.schedule_type;
                if (c.send_date) document.getElementById('bs-bm-date').value = c.send_date;
                if (c.monthly_days) document.getElementById('bs-bm-monthly').value = c.monthly_days;
                if (c.send_time) document.getElementById('bs-bm-time').value = c.send_time;
                if (c.recipient_email) document.getElementById('bs-bm-email').value = c.recipient_email;
                if (c.promo_min_pct) document.getElementById('bs-bm-promo-pct').value = c.promo_min_pct;
                if (c.maint_min_pct) document.getElementById('bs-bm-maint-pct').value = c.maint_min_pct;
                toggleTypeUI();
            }
        } catch (e) {}

        document.getElementById('bs-bm-close').onclick = function() { overlay.remove(); };

        document.getElementById('bs-bm-save-btn').onclick = async function() {
            var payload = collectPayload();
            if (payload.enabled && !payload.recipient_email) {
                showMsg('수신 이메일 주소를 입력해 주세요.', true);
                return;
            }
            try {
                var r = await fetch(window.API_BASE + '/api/report/badge-schedule', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                var d = await r.json();
                if (!r.ok || !d.success) throw new Error(d.message || '저장 실패');
                showMsg('✓ 예약 설정이 DB에 저장되었습니다.', false);
            } catch (err) {
                showMsg('저장 오류: ' + err.message, true);
            }
        };

        document.getElementById('bs-bm-test-btn').onclick = async function() {
            var payload = collectPayload();
            if (!payload.recipient_email) {
                showMsg('테스트 발송할 수신 이메일을 입력해 주세요.', true);
                return;
            }
            showMsg('📨 리포트 메일을 발송하는 중입니다...', false);
            try {
                var r = await fetch(window.API_BASE + '/api/report/badge-send-now', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                var d = await r.json();
                if (!r.ok || !d.success) throw new Error(d.message || '발송 실패');
                showMsg('✓ 발송 완료! (기수: ' + d.periodLabel + ' / 승급 ' + d.promoCount + '명, 유지 ' + d.maintCount + '명)', false);
            } catch (err) {
                showMsg('발송 실패: ' + err.message, true);
            }
        };
    };

    // 우측 세로 슬라이드 독에 [배지 리포트 메일 예약] 아이콘 장착
    function mountBadgeMailDockBtn() {
        var tray = document.getElementById('bsBodyVerticalSlideTray');
        if (!tray || document.getElementById('bsVDockBadgeMailBtn')) return;

        var btn = document.createElement('button');
        btn.id = 'bsVDockBadgeMailBtn';
        btn.type = 'button';
        btn.className = 'bs-vdock-icon-btn';
        btn.title = '배지 파트너 리포트 자동 메일 발송 설정';
        btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>';
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            window.openBadgeReportMailModal();
        });
        tray.appendChild(btn);
    }

    setInterval(mountBadgeMailDockBtn, 600);
    setTimeout(mountBadgeMailDockBtn, 200);
    console.log('[Cellvia Sim] Badge Report Scheduled Mail Patch Loaded: Version-1.0');
})();
// ============================================================================
// [58] 🤖 AI 어드바이저 복원 (닫기 버튼 버그 수정 + 질문 입력창/Q&A 기능 추가) [Version-2.0]
// ============================================================================
(function initAiAdvisorRestorePatchV2_0() {
    var AI_BTN_KEYWORDS = ['ai', '어드바이저', 'advisor', '어시스턴트', '진단', '코치'];

    function isAiAdvisorButton(el) {
        if (!el || el.nodeType !== 1) return false;
        // AI 어드바이저 모달 내부 클릭(닫기 버튼, 전송 버튼 등)은 재오픈 대상에서 완전 제외
        if (el.closest && el.closest('#bs-ai-advisor-fallback-modal')) return false;

        var btn = el.closest ? el.closest('button, a, [role="button"], .bs-vdock-icon-btn') : null;
        if (!btn) return false;

        var sig = [
            btn.id || '',
            btn.className || '',
            btn.getAttribute('title') || '',
            btn.getAttribute('aria-label') || '',
            btn.getAttribute('data-tooltip') || '',
            btn.innerText || ''
        ].join(' ').toLowerCase();

        if (/close|닫기|mail|메일|user|이용자|logout|로그아웃|git|setting|설정|help|보상/.test(sig)) return false;
        return AI_BTN_KEYWORDS.some(function(k) { return sig.indexOf(k) !== -1; });
    }

    function bringToFront(el) {
        if (!el) return;
        if (typeof window.bringModalToFrontV52 === 'function') {
            window.bringModalToFrontV52(el);
        } else {
            el.style.setProperty('z-index', '2147483640', 'important');
        }
    }

    function findExistingAiModal() {
        var candidates = document.querySelectorAll('[id*="advisor" i], [id*="aiModal" i], [id*="ai-modal" i], [class*="advisor" i]');
        for (var i = 0; i < candidates.length; i++) {
            var c = candidates[i];
            if (c.id === 'bs-ai-advisor-fallback-modal') continue;
            if (c.tagName === 'DIV' || c.tagName === 'SECTION') return c;
        }
        return null;
    }

    function getSelectedContext() {
        var selId = window.currentSelectedId || (window.treeData && window.treeData.id) || null;
        var member = (typeof window.findMemberNode === 'function' && selId) ? window.findMemberNode(selId) : (window.treeData || null);
        var perf = Array.isArray(window.perfData) && window.perfData.length > 0 ? window.perfData[0] : null;
        return { member: member, perf: perf };
    }

    function generateAiReply(question) {
        var ctx = getSelectedContext();
        var member = ctx.member;
        var perf = ctx.perf;
        var q = String(question || '').trim();
        var fmt = function(n) { return Number(n || 0).toLocaleString('ko-KR'); };

        if (!member) {
            return '계보도에서 분석할 파트너 카드를 먼저 클릭한 뒤 질문해 주세요.';
        }

        var name = member.name || '-';
        var id = member.id || '-';
        var rank = String(member.rank || member.rank_name || 'GUEST').toUpperCase();
        var leftCv = perf ? Number(perf.leftAccCV || perf.leftCV || 0) : 0;
        var rightCv = perf ? Number(perf.rightAccCV || perf.rightCV || 0) : 0;
        var leftPv = perf ? Number(perf.leftAccPV || perf.leftPV || 0) : 0;
        var rightPv = perf ? Number(perf.rightAccPV || perf.rightPV || 0) : 0;
        var matchedCv = perf ? Number(perf.matchedCV || 0) : 0;
        var selfCv = perf ? Number(perf.selfTermCV || 0) : 0;
        var periodLabel = perf ? (perf.periodLabel || '최근 기수') : '실적 없음';
        var weakLeg = leftCv <= rightCv ? '좌(A) 라인' : '우(B) 라인';
        var diffCv = Math.abs(leftCv - rightCv);

        if (/승급|직급|타이틀/.test(q)) {
            var minorPv = Math.min(leftPv, rightPv);
            return '<b>' + name + ' (' + id + ')</b> 파트너의 현재 직급은 <b>' + rank + '</b>입니다.<br>' +
                '• 좌(A) 누적 PV: ' + fmt(leftPv) + ' PV / 우(B) 누적 PV: ' + fmt(rightPv) + ' PV<br>' +
                '• 현재 소실적 누적 PV는 <b>' + fmt(minorPv) + ' PV</b>입니다. 다음 직급 승급을 위해 <b>' + weakLeg + '</b> 볼륨 확대를 우선 권장합니다.';
        }

        if (/유지|품위/.test(q)) {
            var recCv = matchedCv + selfCv;
            return '<b>' + periodLabel + '</b> 기준 품위유지 인정 CV는 <b>' + fmt(recCv) + ' CV</b>입니다. (공제 CV ' + fmt(matchedCv) + ' + 본인 당기 CV ' + fmt(selfCv) + ')<br>' +
                '• DIRECTOR 유지 기준: 2,100,000 CV / EMERALD 유지 기준: 3,500,000 CV / DIAMOND 유지 기준: 10,000,000 CV';
        }

        if (/수당|보너스|매칭|지원|추천/.test(q)) {
            if (!perf) return '하단 실적 집계 데이터가 아직 로드되지 않았습니다. 파트너 카드를 클릭해 실적을 불러온 뒤 다시 질문해 주세요.';
            var total = Number(perf.directBonus || 0) + Number(perf.teamBonus || 0) + Number(perf.matchingBonus || 0) + Number(perf.levelBonus || 0);
            return '<b>' + name + '</b> 파트너의 <b>' + periodLabel + '</b> 수당 현황입니다.<br>' +
                '• 추천수당: ' + fmt(perf.directBonus) + '원<br>' +
                '• 지원수당: ' + fmt(perf.teamBonus) + '원<br>' +
                '• 추천매칭수당: ' + fmt(perf.matchingBonus) + '원<br>' +
                '• 품위유지수당: ' + fmt(perf.levelBonus) + '원<br>' +
                '• <b>합계: ' + fmt(total) + '원</b>';
        }

        if (/라인|밸런스|소실적|배치|전략/.test(q)) {
            return '<b>' + periodLabel + '</b> 기준 <b>' + weakLeg + '</b>이 소실적이며, 대실적과의 차이는 <b>' + fmt(diffCv) + ' CV</b>입니다.<br>' +
                '신규 매출·구독을 <b>' + weakLeg + '</b>에 집중 배치하면 공제 CV와 지원수당을 가장 효율적으로 높일 수 있습니다.';
        }

        return '<b>' + name + ' (' + id + ', ' + rank + ')</b> 파트너 요약입니다.<br>' +
            '• 소실적 라인: <b>' + weakLeg + '</b> (좌/우 CV 차이: ' + fmt(diffCv) + ' CV)<br>' +
            '• <i>"승급 조건", "품위유지 현황", "수당 내역", "라인 배치 전략"</i> 등으로 질문해 주시면 상세히 안내해 드립니다.';
    }

    function openFallbackAiAdvisorModal() {
        var existing = document.getElementById('bs-ai-advisor-fallback-modal');
        if (existing) {
            bringToFront(existing);
            return;
        }

        var ctx = getSelectedContext();
        var member = ctx.member;
        var perf = ctx.perf;

        var mName = member ? (member.name || '-') : '선택된 파트너 없음';
        var mId = member ? (member.id || '-') : '-';
        var mRank = member ? String(member.rank || member.rank_name || 'GUEST').toUpperCase() : '-';
        var leftCv = perf ? Number(perf.leftAccCV || perf.leftCV || 0) : 0;
        var rightCv = perf ? Number(perf.rightAccCV || perf.rightCV || 0) : 0;
        var periodLabel = perf ? (perf.periodLabel || '최근 기수') : '실적 데이터 없음';
        var weakLeg = leftCv <= rightCv ? '좌(A) 라인' : '우(B) 라인';
        var diffCv = Math.abs(leftCv - rightCv);

        var modal = document.createElement('div');
        modal.id = 'bs-ai-advisor-fallback-modal';
        modal.style.cssText = 'position:fixed; top:80px; right:64px; width:440px; max-width:92vw; max-height:80vh; background:#0f172a; border:1.5px solid #8b5cf6; border-radius:12px; box-shadow:0 24px 55px rgba(0,0,0,0.88); color:#f8fafc; display:flex; flex-direction:column; overflow:hidden; font-family:inherit;';

        modal.innerHTML = [
            '<div id="bs-ai-adv-header" style="height:44px; flex-shrink:0; background:linear-gradient(90deg,#1e1b4b,#312e81); border-bottom:1px solid #4c1d95; display:flex; align-items:center; justify-content:space-between; padding:0 14px; cursor:move;">',
            '  <strong style="font-size:13.5px; color:#c4b5fd;">🤖 AI 비즈니스 어드바이저</strong>',
            '  <button type="button" id="bs-adv-close-btn" style="background:#334155; border:1px solid #475569; color:#e2e8f0; border-radius:5px; padding:3px 9px; font-size:11.5px; font-weight:700; cursor:pointer;">닫기 ✕</button>',
            '</div>',
            '<div style="padding:12px 14px; border-bottom:1px solid #1e293b; background:#111827; flex-shrink:0;">',
            '  <div style="display:flex; justify-content:space-between; align-items:center;">',
            '    <div style="font-size:12.5px; font-weight:800; color:#fff;">' + mName + ' <span style="color:#60a5fa; font-weight:600;">(' + mId + ')</span></div>',
            '    <span style="padding:2px 8px; border-radius:999px; background:rgba(139,92,246,0.22); border:1px solid #8b5cf6; color:#ddd6fe; font-size:10.5px; font-weight:800;">' + mRank + '</span>',
            '  </div>',
            '  <div style="margin-top:6px; font-size:11.5px; color:#94a3b8;">' + periodLabel + ' · 소실적: <b style="color:#fbbf24;">' + weakLeg + '</b> (차이 ' + diffCv.toLocaleString('ko-KR') + ' CV)</div>',
            '</div>',
            '<div id="bs-adv-chat-log" style="flex:1; min-height:180px; max-height:340px; overflow-y:auto; padding:12px 14px; display:flex; flex-direction:column; gap:10px; font-size:12.5px; line-height:1.55;">',
            '  <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:10px 12px; color:#e2e8f0;">',
            '    안녕하세요! 선택된 파트너의 <b>승급 조건, 품위유지, 수당 내역, 라인 배치 전략</b>에 대해 무엇이든 질문해 주세요.',
            '  </div>',
            '</div>',
            '<div style="padding:10px 12px; border-top:1px solid #1e293b; background:#0b1120; display:flex; gap:8px; flex-shrink:0;">',
            '  <input type="text" id="bs-adv-question-input" placeholder="질문을 입력하세요 (예: 승급 조건, 품위유지, 수당 내역)" autocomplete="off" style="flex:1; padding:8px 10px; background:#111827; border:1px solid #475569; border-radius:6px; color:#fff; font-size:12px; outline:none;">',
            '  <button type="button" id="bs-adv-send-btn" style="padding:8px 14px; background:#7c3aed; border:1px solid #a78bfa; color:#fff; border-radius:6px; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;">질문</button>',
            '</div>'
        ].join('');

        document.body.appendChild(modal);
        bringToFront(modal);

        var closeBtn = document.getElementById('bs-adv-close-btn');
        var inputEl = document.getElementById('bs-adv-question-input');
        var sendBtn = document.getElementById('bs-adv-send-btn');
        var chatLog = document.getElementById('bs-adv-chat-log');

        closeBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            modal.remove();
        });

        function submitQuestion() {
            var q = inputEl.value.trim();
            if (!q) return;
            inputEl.value = '';

            var userBubble = document.createElement('div');
            userBubble.style.cssText = 'align-self:flex-end; max-width:85%; background:#4c1d95; border:1px solid #7c3aed; color:#fff; border-radius:8px; padding:8px 11px;';
            userBubble.innerText = q;
            chatLog.appendChild(userBubble);

            var aiBubble = document.createElement('div');
            aiBubble.style.cssText = 'align-self:flex-start; max-width:92%; background:#1e293b; border:1px solid #334155; color:#e2e8f0; border-radius:8px; padding:9px 11px;';
            aiBubble.innerHTML = generateAiReply(q);
            chatLog.appendChild(aiBubble);

            chatLog.scrollTop = chatLog.scrollHeight;
        }

        sendBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            submitQuestion();
        });

        inputEl.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                submitQuestion();
            }
        });

        modal.addEventListener('mousedown', function() { bringToFront(modal); });
        setTimeout(function() { inputEl.focus(); }, 50);
    }

    function triggerAiAdvisor() {
        var existingFns = [
            'openAiAdvisorModal',
            'openAIAdvisorModal',
            'openAiAdvisor',
            'openAIAdvisor',
            'toggleAiAdvisor',
            'openAdvisorModal'
        ];

        for (var i = 0; i < existingFns.length; i++) {
            var fn = window[existingFns[i]];
            if (typeof fn === 'function' && !fn._isFallbackV58) {
                try {
                    fn();
                    var m = findExistingAiModal();
                    if (m) {
                        m.style.setProperty('display', 'flex', 'important');
                        bringToFront(m);
                        return;
                    }
                } catch (err) {
                    console.warn('[AI Advisor Restore] 기존 함수 실행 오류:', err);
                }
            }
        }

        var existingDomModal = findExistingAiModal();
        if (existingDomModal) {
            existingDomModal.style.setProperty('display', 'flex', 'important');
            bringToFront(existingDomModal);
            return;
        }

        openFallbackAiAdvisorModal();
    }

    document.addEventListener('click', function(e) {
        if (!isAiAdvisorButton(e.target)) return;
        setTimeout(function() {
            var existingDomModal = findExistingAiModal();
            if (existingDomModal && window.getComputedStyle(existingDomModal).display !== 'none') {
                bringToFront(existingDomModal);
            } else {
                triggerAiAdvisor();
            }
        }, 60);
    }, true);

    console.log('[Cellvia Sim] AI Advisor Restore (Close Fix + Chat Input) Loaded: Version-2.0');
})();
// ============================================================================
// [59] 📱 아이폰 17 Pro 모바일 반응형 UI (헤더 2줄 배치·인원수 표기 숨김 + 터치 팬/핀치줌) [Version-2.4]
// ============================================================================
(function initMobileResponsivePatchV2_4() {
    // 1) iOS Safe Area 및 입력 시 자동 확대 방지용 Viewport 메타 태그 보정
    var vp = document.querySelector('meta[name="viewport"]');
    if (!vp) {
        vp = document.createElement('meta');
        vp.name = 'viewport';
        document.head.appendChild(vp);
    }
    vp.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

    var oldStyle = document.getElementById('bs-mobile-responsive-style-v59');
    if (oldStyle) oldStyle.remove();

    var style = document.createElement('style');
    style.id = 'bs-mobile-responsive-style-v59';
    style.textContent = [
        ':root { --bs-mobile-topbar-h: 88px; }',
        '@media screen and (max-width: 768px) {',
        '  html, body {',
        '    width: 100%; height: 100dvh; overflow: hidden;',
        '    overscroll-behavior: none; -webkit-tap-highlight-color: transparent;',
        '    touch-action: manipulation;',
        '  }',
        '  /* 모바일 전용 숨김 클래스 (선택 파트너 하단 인원수 표기 등) */',
        '  .bs-mobile-hide-v59 { display: none !important; }',
        '',
        '  /* 모달/패널 입력창 iOS 자동 확대 방지 */',
        '  #salesWidget input, #salesWidget select, #bonusDetailModal input, #bonusDetailModal select,',
        '  #memberEditModal input, #addPartnerModal input, #bs-user-manage-modal input, #bs-badge-mail-modal input, #bs-ai-advisor-fallback-modal input {',
        '    font-size: 16px !important;',
        '  }',
        '',
        '  /* 🌟 상단 헤더: 모바일 2줄 자동 줄바꿈 배치 (버튼 내부 글자 깨짐 방지) */',
        '  .bs-mobile-topbar-v59 {',
        '    display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: flex-start !important;',
        '    flex-wrap: wrap !important; overflow: visible !important;',
        '    row-gap: 6px !important; column-gap: 6px !important;',
        '    padding: max(6px, env(safe-area-inset-top)) 10px 8px 10px !important;',
        '    width: 100vw !important; max-width: 100vw !important; height: auto !important; min-height: 76px !important;',
        '    box-sizing: border-box !important;',
        '  }',
        '  .bs-mobile-topbar-v59 > div, .bs-mobile-topbar-v59 > span, .bs-mobile-topbar-v59 > nav {',
        '    display: inline-flex !important; flex-direction: row !important; flex-wrap: wrap !important;',
        '    align-items: center !important; gap: 6px !important;',
        '    width: auto !important; max-width: 100% !important; overflow: visible !important;',
        '  }',
        '  .bs-mobile-topbar-v59 button, .bs-mobile-topbar-v59 select, .bs-mobile-topbar-v59 input, .bs-mobile-topbar-v59 a {',
        '    flex-shrink: 0 !important; white-space: nowrap !important; word-break: keep-all !important;',
        '    height: 28px !important; font-size: 11.5px !important; padding: 0 7px !important; width: auto !important;',
        '  }',
        '  .bs-mobile-topbar-v59 h1, .bs-mobile-topbar-v59 .logo, .bs-mobile-topbar-v59 .brand {',
        '    flex-shrink: 0 !important; white-space: nowrap !important; font-size: 13.5px !important; margin: 0 !important;',
        '  }',
        '',
        '  /* 메인 워크스페이스: 2줄 헤더 높이만큼 자동으로 아래 배치 */',
        '  #main-workspace {',
        '    top: var(--bs-mobile-topbar-h) !important;',
        '    height: calc(100dvh - var(--bs-mobile-topbar-h)) !important;',
        '  }',
        '',
        '  /* 줌 컨트롤 버튼: 2줄 헤더 아래에 겹치지 않게 배치 */',
        '  .zoom-controls {',
        '    top: calc(var(--bs-mobile-topbar-h) + 8px) !important;',
        '    right: 10px !important;',
        '    transform: scale(0.92); transform-origin: top right;',
        '  }',
        '',
        '  /* 좌측 매출/구독 패널: 모바일 전체 폭 드로어 */',
        '  #salesWidget {',
        '    width: 100vw !important; max-width: 100vw !important;',
        '    top: var(--bs-mobile-topbar-h) !important;',
        '    bottom: env(safe-area-inset-bottom) !important;',
        '    height: calc(100dvh - var(--bs-mobile-topbar-h) - env(safe-area-inset-bottom)) !important;',
        '  }',
        '',
        '  /* 하단 실적 집계 패널: 모바일 바텀 시트 + 부드러운 가로 스크롤 */',
        '  #perfWidget {',
        '    width: 100vw !important; left: 0 !important; right: 0 !important;',
        '    max-height: 54dvh !important;',
        '    padding-bottom: env(safe-area-inset-bottom) !important;',
        '  }',
        '  #perfWidget table { font-size: 11px !important; }',
        '  #perfWidget th, #perfWidget td { padding: 5px 6px !important; white-space: nowrap !important; }',
        '',
        '  /* 모든 모달창: 모바일 화면 폭(96vw) 및 안전 높이(84dvh) 맞춤 */',
        '  #bonusDetailModal > div, #memberEditModal > div, #addPartnerModal > div, #partnerModal > div, #bizNavModal > div,',
        '  #bs-user-manage-modal > div, #bs-badge-mail-modal > div {',
        '    width: 96vw !important; max-width: 96vw !important;',
        '    max-height: 82dvh !important; overflow-y: auto !important;',
        '    -webkit-overflow-scrolling: touch;',
        '  }',
        '  .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29 {',
        '    width: 96vw !important; max-width: 96vw !important;',
        '    height: 80dvh !important; max-height: 80dvh !important;',
        '    left: 2vw !important; top: calc(var(--bs-mobile-topbar-h) + 4px) !important;',
        '    transform: none !important;',
        '  }',
        '  #bs-ai-advisor-fallback-modal {',
        '    width: 94vw !important; max-width: 94vw !important;',
        '    right: 3vw !important; left: 3vw !important;',
        '    top: calc(var(--bs-mobile-topbar-h) + 6px) !important;',
        '    max-height: 74dvh !important;',
        '  }',
        '',
        '  /* 우측 세로 슬라이드 독: 엄지 터치 최적화 크기 및 하단 안전 여백 */',
        '  #bsBodyVerticalSlideTray {',
        '    right: 6px !important;',
        '    bottom: calc(44px + env(safe-area-inset-bottom)) !important;',
        '    gap: 6px !important;',
        '  }',
        '  .bs-vdock-icon-btn {',
        '    width: 38px !important; height: 38px !important;',
        '    border-radius: 10px !important;',
        '  }',
        '}'
    ].join('\n');
    document.head.appendChild(style);

    // 2) 상단 헤더 자동 감지 + 2줄 높이 실시간 동기화 + 선택 파트너 하단 인원수 표기 숨김
    function applyMobileTopbarAdjustments() {
        var candidates = document.querySelectorAll('body > header, body > div, body > nav, #topbar, #header, .top-header');
        var topbar = null;

        for (var i = 0; i < candidates.length; i++) {
            var el = candidates[i];
            if (!el || el.id === 'main-workspace' || el.id === 'canvas-container' || el.id === 'salesWidget' || el.id === 'perfWidget') continue;
            var rect = el.getBoundingClientRect();
            var txt = String(el.innerText || '');
            if (rect.top <= 12 && rect.height >= 36 && rect.height <= 160 && rect.width >= 200 && (txt.indexOf('V3.0') !== -1 || txt.indexOf('이번기수') !== -1 || txt.indexOf('Total') !== -1)) {
                if (!el.classList.contains('bs-mobile-topbar-v59')) {
                    el.classList.add('bs-mobile-topbar-v59');
                }
                topbar = el;
                break;
            }
        }

        if (!topbar) return;

        // 선택 파트너 하단 인원수 배지(A:xx / B:xx / Total) 찾아 모바일 숨김 클래스 부여
        var nodes = topbar.querySelectorAll('div, span');
        for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            var nTxt = String(n.innerText || '').trim();
            if (/A:\s*\d+.*B:\s*\d+/i.test(nTxt) && nTxt.indexOf('이번기수') === -1 && nTxt.indexOf('V3.0') === -1) {
                var target = n;
                while (target.parentElement && target.parentElement !== topbar) {
                    if (String(target.parentElement.innerText || '').trim() === nTxt) {
                        target = target.parentElement;
                    } else {
                        break;
                    }
                }
                target.classList.add('bs-mobile-hide-v59');
            }
        }

        // 2줄로 늘어난 실제 헤더 높이를 CSS 변수에 반영
        if (window.innerWidth <= 768) {
            var h = Math.ceil(topbar.getBoundingClientRect().height);
            if (h >= 48 && h <= 160) {
                document.documentElement.style.setProperty('--bs-mobile-topbar-h', h + 'px');
            }
        }
    }

    // 3) 모바일 계보도 터치 제스처 (한 손가락 드래그 이동 + 두 손가락 핀치 줌)
    function initTreeTouchGestures() {
        var container = document.getElementById('canvas-container') || document.getElementById('tree-container') || document.body;
        if (!container || container._bsTouchGestureBoundV59) return;
        container._bsTouchGestureBoundV59 = true;

        var isPanning = false;
        var isPinching = false;
        var startX = 0, startY = 0;
        var initPanX = 0, initPanY = 0;
        var initPinchDist = 0, initScale = 0.85;

        function getTouchDist(t1, t2) {
            var dx = t1.clientX - t2.clientX;
            var dy = t1.clientY - t2.clientY;
            return Math.sqrt(dx * dx + dy * dy);
        }

        function applyTreeTransform() {
            var wrapper = document.getElementById('tree-wrapper') || document.querySelector('.tree-wrapper');
            if (!wrapper) return;
            wrapper.style.setProperty('transform-origin', '0 0', 'important');
            wrapper.style.setProperty(
                'transform',
                'translate(' + window.panX + 'px, ' + window.panY + 'px) scale(' + window.scale + ')',
                'important'
            );
        }

        function isInsideInteractiveOverlay(target) {
            if (!target || !target.closest) return false;
            return Boolean(target.closest(
                '.bs-mobile-topbar-v59, #topbar, header, #salesWidget, #perfWidget, #filterWidget, #bonusDetailModal, #memberEditModal, ' +
                '#addPartnerModal, #partnerModal, #bizNavModal, .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29, ' +
                '#bs-user-manage-modal, #bs-badge-mail-modal, #bs-ai-advisor-fallback-modal, #bsBodyVerticalSlideTray'
            ));
        }

        container.addEventListener('touchstart', function(e) {
            if (isInsideInteractiveOverlay(e.target)) return;

            if (e.touches.length === 1) {
                isPanning = true;
                isPinching = false;
                startX = e.touches[0].clientX;
                startY = e.touches[0].clientY;
                initPanX = typeof window.panX === 'number' ? window.panX : 0;
                initPanY = typeof window.panY === 'number' ? window.panY : 0;
            } else if (e.touches.length === 2) {
                isPanning = false;
                isPinching = true;
                initPinchDist = getTouchDist(e.touches[0], e.touches[1]);
                initScale = typeof window.scale === 'number' ? window.scale : 0.85;
            }
        }, { passive: true });

        container.addEventListener('touchmove', function(e) {
            if (isInsideInteractiveOverlay(e.target)) return;

            if (isPanning && e.touches.length === 1) {
                var dx = e.touches[0].clientX - startX;
                var dy = e.touches[0].clientY - startY;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                    e.preventDefault();
                    window.panX = initPanX + dx;
                    window.panY = initPanY + dy;
                    applyTreeTransform();
                }
            } else if (isPinching && e.touches.length === 2 && initPinchDist > 0) {
                e.preventDefault();
                var curDist = getTouchDist(e.touches[0], e.touches[1]);
                var nextScale = initScale * (curDist / initPinchDist);
                window.scale = Math.max(0.2, Math.min(2.0, nextScale));
                applyTreeTransform();
            }
        }, { passive: false });

        container.addEventListener('touchend', function(e) {
            if (e.touches.length < 2) isPinching = false;
            if (e.touches.length === 0) isPanning = false;
        }, { passive: true });
    }

    applyMobileTopbarAdjustments();
    setTimeout(applyMobileTopbarAdjustments, 300);
    setTimeout(applyMobileTopbarAdjustments, 1000);
    setInterval(applyMobileTopbarAdjustments, 1500);
    window.addEventListener('resize', applyMobileTopbarAdjustments);

    initTreeTouchGestures();
    console.log('[Cellvia Sim] Mobile Responsive (2-Row Header + Auto Height Sync) Loaded: Version-2.4');
})();
// ============================================================================
// [60] 매출·구독내역 패널(#salesWidget) 상단 닫기 버튼 + 모바일 하단 실적창 밀림 방지 패치 [Version-2.0]
// ============================================================================
(function initSalesWidgetCloseButtonV2_0() {
    // 1) 모바일에서 하단 실적 집계창(#perfWidget)이 좌측 패널 폭만큼 밀리는 현상 원천 차단 CSS
    if (!document.getElementById('bs-perf-mobile-lock-v60')) {
        var st = document.createElement('style');
        st.id = 'bs-perf-mobile-lock-v60';
        st.textContent = [
            '@media screen and (max-width: 768px) {',
            '  #perfWidget {',
            '    left: 0px !important;',
            '    right: 0px !important;',
            '    margin-left: 0px !important;',
            '    transform: none !important;',
            '    width: 100vw !important;',
            '    max-width: 100vw !important;',
            '  }',
            '}'
        ].join('\n');
        document.head.appendChild(st);
    }

    function resetPerfWidgetPositionOnMobile() {
        if (window.innerWidth > 768) return;
        var perf = document.getElementById('perfWidget');
        if (!perf) return;
        perf.style.setProperty('left', '0px', 'important');
        perf.style.setProperty('right', '0px', 'important');
        perf.style.setProperty('margin-left', '0px', 'important');
        perf.style.setProperty('transform', 'none', 'important');
        perf.style.setProperty('width', '100vw', 'important');
    }

    function closeSalesWidget() {
        var panel = document.getElementById('salesWidget');
        if (!panel) return;

        // 기존 토글 함수가 있으면 우선 호출하여 상태/화살표 동기화
        if (typeof window.toggleSalesWidget === 'function') {
            var isCollapsed = panel.classList.contains('collapsed') || window.getComputedStyle(panel).display === 'none';
            if (!isCollapsed) {
                window.toggleSalesWidget();
            }
        } else {
            panel.classList.add('collapsed');
            panel.classList.remove('open', 'active', 'show');
            panel.style.display = 'none';
        }

        // 닫힘 직후 하단 실적 집계창 위치 즉시 보정
        resetPerfWidgetPositionOnMobile();
        setTimeout(resetPerfWidgetPositionOnMobile, 80);
        setTimeout(resetPerfWidgetPositionOnMobile, 250);
    }

    function mountCloseButton() {
        var panel = document.getElementById('salesWidget');
        if (!panel || document.getElementById('bs-sales-widget-close-btn')) return;

        var btn = document.createElement('button');
        btn.id = 'bs-sales-widget-close-btn';
        btn.type = 'button';
        btn.innerText = '닫기 ✕';
        btn.title = '매출·구독내역 닫기';
        btn.style.cssText = [
            'background:#334155',
            'border:1px solid #475569',
            'color:#f1f5f9',
            'border-radius:5px',
            'padding:4px 10px',
            'font-size:11.5px',
            'font-weight:700',
            'cursor:pointer',
            'white-space:nowrap',
            'flex-shrink:0',
            'z-index:10'
        ].join(';');

        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            closeSalesWidget();
        });

        var header = panel.querySelector('.widget-header, .panel-header, .sales-header, header') || panel.firstElementChild;
        if (header && header.tagName === 'DIV' && header.offsetHeight <= 70) {
            var cs = window.getComputedStyle(header);
            if (cs.display !== 'flex') {
                header.style.display = 'flex';
                header.style.alignItems = 'center';
                header.style.justifyContent = 'space-between';
            }
            btn.style.marginLeft = 'auto';
            header.appendChild(btn);
        } else {
            if (window.getComputedStyle(panel).position === 'static') {
                panel.style.position = 'relative';
            }
            btn.style.position = 'absolute';
            btn.style.top = '10px';
            btn.style.right = '10px';
            panel.appendChild(btn);
        }
    }

    // 기존 toggleSalesWidget 실행 시에도 모바일 하단 실적창 위치 자동 보정
    if (typeof window.toggleSalesWidget === 'function' && !window.toggleSalesWidget._perfLockedV60) {
        var origToggle = window.toggleSalesWidget;
        var wrappedToggle = function() {
            var res = origToggle.apply(this, arguments);
            resetPerfWidgetPositionOnMobile();
            setTimeout(resetPerfWidgetPositionOnMobile, 80);
            return res;
        };
        wrappedToggle._perfLockedV60 = true;
        window.toggleSalesWidget = wrappedToggle;
    }

    mountCloseButton();
    setTimeout(mountCloseButton, 400);
    setInterval(mountCloseButton, 1200);
    console.log('[Cellvia Sim] Sales Widget Close Button & Mobile Perf Lock Patch Loaded: Version-2.0');
})();
// ============================================================================
// [61] 📱 모바일 새로고침 시 [최상위 + 1대 2명] 맞춤 축소 & 자동 리셋 방지 패치 [Version-2.0]
// ============================================================================
(function initMobileTreeRootAndGen1FitV2_0() {
    if (window.innerWidth > 768) return;

    var userInteracted = false;

    function getCurrentDomScale(el) {
        try {
            var tf = window.getComputedStyle(el).transform;
            if (tf && tf !== 'none') {
                var m = tf.match(/matrix\(([^,]+),/);
                if (m && m[1]) {
                    var s = parseFloat(m[1]);
                    if (!isNaN(s) && s > 0.05) return s;
                }
            }
        } catch (e) {}
        return (typeof window.scale === 'number' && window.scale > 0.05) ? window.scale : 1;
    }

    function getCardElFromLi(li) {
        if (!li) return null;
        for (var i = 0; i < li.children.length; i++) {
            var ch = li.children[i];
            if (ch.tagName !== 'UL' && ch.tagName !== 'STYLE' && ch.tagName !== 'SCRIPT') {
                return ch;
            }
        }
        return li.querySelector('[data-member-id], .node-card, .member-card, .card');
    }

    function fitRootAndGen1ToMobile() {
        if (window.innerWidth > 768 || userInteracted) return false;

        var container = document.getElementById('canvas-container');
        var wrapper = document.getElementById('tree-wrapper');
        var treeRoot = document.getElementById('tree-root');
        if (!container || !wrapper || !treeRoot) return false;

        var rootLi = treeRoot.querySelector('ul > li');
        if (!rootLi) return false;

        var targetCards = [];
        var rootCard = getCardElFromLi(rootLi);
        if (rootCard) targetCards.push(rootCard);

        // 1대 직계 하위 파트너(좌/우 최대 2명) 카드 수집
        var childUl = null;
        for (var i = 0; i < rootLi.children.length; i++) {
            if (rootLi.children[i].tagName === 'UL') {
                childUl = rootLi.children[i];
                break;
            }
        }
        if (childUl) {
            for (var j = 0; j < childUl.children.length; j++) {
                if (childUl.children[j].tagName === 'LI') {
                    var cCard = getCardElFromLi(childUl.children[j]);
                    if (cCard) targetCards.push(cCard);
                }
            }
        }

        if (targetCards.length === 0) return false;

        var curScale = getCurrentDomScale(wrapper);
        var wRect = wrapper.getBoundingClientRect();
        var minX = Infinity, maxX = -Infinity, minY = Infinity;

        targetCards.forEach(function(card) {
            var r = card.getBoundingClientRect();
            if (r.width <= 0) return;
            var x1 = (r.left - wRect.left) / curScale;
            var x2 = (r.right - wRect.left) / curScale;
            var y1 = (r.top - wRect.top) / curScale;
            if (x1 < minX) minX = x1;
            if (x2 > maxX) maxX = x2;
            if (y1 < minY) minY = y1;
        });

        if (!isFinite(minX) || !isFinite(maxX) || maxX <= minX) return false;

        var cWidth = container.clientWidth || window.innerWidth;
        var groupWidth = maxX - minX;
        var groupCenterX = (minX + maxX) / 2;

        // 최상위 + 1대 2명이 화면 폭의 90%에 여유 있게 들어오도록 배율 산출
        var fitScale = Math.max(0.32, Math.min(0.85, (cWidth * 0.90) / groupWidth));
        fitScale = Math.round(fitScale * 100) / 100;

        var fitPanX = Math.round((cWidth / 2) - (groupCenterX * fitScale));
        var fitPanY = Math.round(24 - (minY * fitScale));

        window.scale = fitScale;
        window.panX = fitPanX;
        window.panY = fitPanY;

        wrapper.style.setProperty('transform-origin', '0px 0px', 'important');
        wrapper.style.setProperty(
            'transform',
            'translate(' + fitPanX + 'px, ' + fitPanY + 'px) scale(' + fitScale + ')',
            'important'
        );
        return true;
    }

    // 사용자가 화면을 터치하거나 줌 버튼을 누르면 자동 보정 즉시 중단
    ['touchstart', 'mousedown'].forEach(function(evtName) {
        document.addEventListener(evtName, function(e) {
            if (e.target && e.target.closest && e.target.closest('#canvas-container, .zoom-controls')) {
                userInteracted = true;
            }
        }, { passive: true, capture: true });
    });

    // 초기 로딩 중 기존 중앙정렬 코드가 덮어쓰는 타이밍(0.15s ~ 2.2s)을 모두 방어
    function scheduleInitialFits() {
        var delays = [150, 450, 900, 1500, 2200];
        delays.forEach(function(ms) {
            setTimeout(function() {
                if (!userInteracted) fitRootAndGen1ToMobile();
            }, ms);
        });
    }

    function watchTreeRender() {
        var treeRoot = document.getElementById('tree-root');
        if (!treeRoot) {
            setTimeout(watchTreeRender, 150);
            return;
        }

        scheduleInitialFits();

        var observer = new MutationObserver(function() {
            if (userInteracted) {
                observer.disconnect();
                return;
            }
            setTimeout(function() {
                if (!userInteracted) fitRootAndGen1ToMobile();
            }, 80);
        });
        observer.observe(treeRoot, { childList: true, subtree: true });

        // 3초 후에는 옵저버 자동 해제
        setTimeout(function() { observer.disconnect(); }, 3000);
    }

    watchTreeRender();
    console.log('[Cellvia Sim] Mobile Tree Root+Gen1 Auto-Fit Loaded: Version-2.0');
})();
// ============================================================================
// [62] 🚀 실제 배포 환경(Render 등)에서 GitHub 원클릭 업로드 아이콘 자동 숨김 패치 [Version-1.0]
// - localhost / 127.0.0.1 로컬 개발 환경에서만 표시되고, 배포 도메인에서는 자동 제거
// ============================================================================
(function initHideGithubBtnOnProdV1_0() {
    var host = String(window.location.hostname || '').toLowerCase();
    var isLocal = (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        window.location.protocol === 'file:'
    );

    // 로컬 개발 환경에서는 아이콘 유지
    if (isLocal) return;

    function removeGithubUploadButtons() {
        var btns = document.querySelectorAll('#bsBodyVerticalSlideTray button, button, a');
        for (var i = 0; i < btns.length; i++) {
            var btn = btns[i];
            var sig = [
                btn.id || '',
                btn.className || '',
                btn.getAttribute('title') || '',
                btn.getAttribute('aria-label') || '',
                btn.getAttribute('onclick') || '',
                btn.innerText || ''
            ].join(' ').toLowerCase();

            if (sig.indexOf('github') !== -1 || sig.indexOf('git-push') !== -1 || sig.indexOf('gitpush') !== -1 || sig.indexOf('원클릭 업로드') !== -1) {
                btn.style.setProperty('display', 'none', 'important');
                btn.remove();
            }
        }
    }

    removeGithubUploadButtons();
    setTimeout(removeGithubUploadButtons, 300);
    setTimeout(removeGithubUploadButtons, 1000);
    setInterval(removeGithubUploadButtons, 1500);
    console.log('[Cellvia Sim] Hide GitHub Upload Icon on Production Loaded: Version-1.0');
})();
// ============================================================================
// [63] 📅 매출 기간 검색 모달창 기간조회 UI 통일 (iframe 내부 완벽 지원 + 이번 기수/이번 달/올해) [Version-2.0]
// ============================================================================
(function initSalesPeriodSearchBarV2_0() {
    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function fmtDate(y, m, d) {
        return y + '-' + pad2(m) + '-' + pad2(d);
    }

    function getLastDay(y, m) {
        return new Date(y, m, 0).getDate();
    }

    function getRangeForMode(mode, refDate) {
        var d = refDate ? new Date(refDate) : new Date();
        var y = d.getFullYear();
        var m = d.getMonth() + 1;
        var day = d.getDate();

        if (mode === 'month') {
            return { start: fmtDate(y, m, 1), end: fmtDate(y, m, getLastDay(y, m)) };
        }
        if (mode === 'year') {
            return { start: fmtDate(y, 1, 1), end: fmtDate(y, 12, 31) };
        }
        // 기본: 이번 기수 (1~15일 / 16일~말일)
        if (day <= 15) {
            return { start: fmtDate(y, m, 1), end: fmtDate(y, m, 15) };
        }
        return { start: fmtDate(y, m, 16), end: fmtDate(y, m, getLastDay(y, m)) };
    }

    function shiftRange(mode, curStartStr, dir) {
        var parts = String(curStartStr || '').split('-');
        var y = parseInt(parts[0], 10) || new Date().getFullYear();
        var m = parseInt(parts[1], 10) || (new Date().getMonth() + 1);
        var d = parseInt(parts[2], 10) || 1;

        if (mode === 'year') {
            var ny = y + dir;
            return { start: fmtDate(ny, 1, 1), end: fmtDate(ny, 12, 31) };
        }

        if (mode === 'month') {
            var dt = new Date(y, (m - 1) + dir, 1);
            var my = dt.getFullYear();
            var mm = dt.getMonth() + 1;
            return { start: fmtDate(my, mm, 1), end: fmtDate(my, mm, getLastDay(my, mm)) };
        }

        // 기수 이동 (dir: -1 이전 기수, +1 다음 기수)
        if (dir < 0) {
            if (d >= 16) {
                return { start: fmtDate(y, m, 1), end: fmtDate(y, m, 15) };
            }
            var prevDt = new Date(y, m - 2, 1);
            var py = prevDt.getFullYear();
            var pm = prevDt.getMonth() + 1;
            return { start: fmtDate(py, pm, 16), end: fmtDate(py, pm, getLastDay(py, pm)) };
        } else {
            if (d <= 15) {
                return { start: fmtDate(y, m, 16), end: fmtDate(y, m, getLastDay(y, m)) };
            }
            var nextDt = new Date(y, m, 1);
            var nxy = nextDt.getFullYear();
            var nxm = nextDt.getMonth() + 1;
            return { start: fmtDate(nxy, nxm, 1), end: fmtDate(nxy, nxm, 15) };
        }
    }

    function triggerDocSearch(doc, scopeEl, startInput, endInput) {
        [startInput, endInput].forEach(function(inp) {
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
        });

        var btns = (scopeEl || doc).querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            if (b.closest && b.closest('.bs-sales-period-bar-v63')) continue;
            var t = String(b.innerText || '').trim();
            if (/^(조회|검색|기간\s*조회|검색하기)$/.test(t)) {
                b.click();
                return;
            }
        }
    }

    function applyBarToDocument(doc) {
        if (!doc || !doc.body) return;
        if (doc.querySelector('.bs-sales-period-bar-v63')) return;

        // 해당 문서의 date input 2개 찾기 (상단 헤더/메일 설정창 제외)
        var allDates = Array.prototype.slice.call(doc.querySelectorAll('input[type="date"]')).filter(function(inp) {
            if (inp.closest && inp.closest('#topbar, .bs-mobile-topbar-v59, #bs-badge-mail-modal, #salesWidget')) return false;
            return true;
        });

        if (allDates.length < 2) return;

        var startInput = allDates[0];
        var endInput = allDates[1];
        var scopeEl = startInput.closest('.modal, [id*="modal" i], .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29') || doc.body;
        var scopeText = String(scopeEl.innerText || '');

        if (!/조회기간|매출\s*기간|전체기간|신규\s*매출/.test(scopeText)) return;

        var parentRow = startInput.parentElement;
        if (!parentRow) return;

        var bar = doc.createElement('div');
        bar.className = 'bs-sales-period-bar-v63';
        bar.style.cssText = [
            'display:inline-flex',
            'align-items:center',
            'flex-wrap:wrap',
            'gap:6px',
            'padding:4px 8px',
            'background:#0f172a',
            'border:1px solid #334155',
            'border-radius:8px'
        ].join(';');

        var modeSelect = doc.createElement('select');
        modeSelect.className = 'bs-sp-mode-v63';
        modeSelect.style.cssText = [
            'height:28px',
            'padding:0 8px',
            'background:#1e293b',
            'border:1px solid #475569',
            'border-radius:6px',
            'color:#f8fafc',
            'font-size:12px',
            'font-weight:700',
            'cursor:pointer',
            'outline:none'
        ].join(';');
        modeSelect.innerHTML = [
            '<option value="term">이번 기수</option>',
            '<option value="month">이번 달</option>',
            '<option value="year">올해</option>'
        ].join('');

        var navGroup = doc.createElement('div');
        navGroup.style.cssText = 'display:inline-flex; align-items:center; gap:2px;';

        var prevBtn = doc.createElement('button');
        prevBtn.type = 'button';
        prevBtn.innerText = '◀ 이전';
        prevBtn.style.cssText = 'height:28px; padding:0 9px; background:#334155; border:1px solid #475569; border-radius:6px 0 0 6px; color:#f8fafc; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap;';

        var nextBtn = doc.createElement('button');
        nextBtn.type = 'button';
        nextBtn.innerText = '다음 ▶';
        nextBtn.style.cssText = 'height:28px; padding:0 9px; background:#334155; border:1px solid #475569; border-radius:0 6px 6px 0; color:#f8fafc; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap;';

        navGroup.appendChild(prevBtn);
        navGroup.appendChild(nextBtn);

        var divider = doc.createElement('span');
        divider.style.cssText = 'display:inline-block; width:1px; height:16px; background:#475569; margin:0 2px;';

        var tilde = doc.createElement('span');
        tilde.innerText = '~';
        tilde.style.cssText = 'color:#94a3b8; font-weight:700; font-size:12.5px;';

        var dateStyle = [
            'height:28px',
            'padding:0 7px',
            'background:#1e293b',
            'border:1px solid #475569',
            'border-radius:6px',
            'color:#60a5fa',
            'font-size:12px',
            'font-weight:800',
            'font-family:monospace',
            'color-scheme:dark',
            'outline:none'
        ].join(';');

        startInput.style.cssText = dateStyle;
        endInput.style.cssText = dateStyle;

        parentRow.insertBefore(bar, startInput);

        // 기존 '~' 텍스트 및 '조회기간' 라벨 정리
        Array.prototype.slice.call(parentRow.childNodes).forEach(function(node) {
            if (node.nodeType === 3 && (node.textContent.trim() === '~' || node.textContent.trim() === '조회기간')) {
                node.textContent = '';
            }
        });
        Array.prototype.slice.call(parentRow.children).forEach(function(ch) {
            if (ch !== bar && String(ch.innerText || '').trim() === '조회기간') {
                ch.style.display = 'none';
            }
        });

        bar.appendChild(modeSelect);
        bar.appendChild(navGroup);
        bar.appendChild(divider);
        bar.appendChild(startInput);
        bar.appendChild(tilde);
        bar.appendChild(endInput);

        function applyRange(range, shouldSearch) {
            startInput.value = range.start;
            endInput.value = range.end;
            if (shouldSearch) {
                triggerDocSearch(doc, scopeEl, startInput, endInput);
            }
        }

        // 기본값: 이번 기수
        modeSelect.value = 'term';
        var initRange = getRangeForMode('term');
        if (startInput.value !== initRange.start || endInput.value !== initRange.end) {
            applyRange(initRange, true);
        }

        modeSelect.addEventListener('change', function() {
            applyRange(getRangeForMode(modeSelect.value), true);
        });

        prevBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            applyRange(shiftRange(modeSelect.value, startInput.value, -1), true);
        });

        nextBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            applyRange(shiftRange(modeSelect.value, startInput.value, 1), true);
        });
    }

    function scanAllDocuments() {
        // 1) 메인 문서 검사
        applyBarToDocument(document);

        // 2) 인페이지 모달 내 모든 iframe 검사
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) applyBarToDocument(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocuments, 500);
    scanAllDocuments();
    console.log('[Cellvia Sim] Sales Period Search Bar (iframe Supported) Loaded: Version-2.0');
})();
// ============================================================================
// [64] 🔍 매출 기간 검색 결과 회원번호 LIKE 필터링 패치 (신규 등록 행 보호 + 집계 자동 갱신) [Version-2.0]
// ============================================================================
(function initSalesMemberIdLikeFilterV2_0() {
    function injectStyle(doc) {
        if (!doc || !doc.head || doc.getElementById('bs-member-id-filter-style-v64')) return;
        var st = doc.createElement('style');
        st.id = 'bs-member-id-filter-style-v64';
        st.textContent = '.bs-member-id-hidden-v64 { display: none !important; }';
        doc.head.appendChild(st);
    }

    function getMemberIdColIndex(table) {
        if (!table) return 1;
        var ths = table.querySelectorAll('thead th');
        for (var i = 0; i < ths.length; i++) {
            var t = String(ths[i].innerText || '').trim();
            if (t.indexOf('회원번호') !== -1 || t.toUpperCase() === 'ID') {
                return i;
            }
        }
        return 1;
    }

    function parseNumFromCell(cell) {
        if (!cell) return 0;
        var inp = cell.querySelector('input');
        var raw = inp ? inp.value : cell.innerText;
        var n = parseFloat(String(raw || '0').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function getCellMemberText(cell) {
        if (!cell) return '';
        var inp = cell.querySelector('input');
        if (inp) return String(inp.value || '').trim().toLowerCase();
        var sel = cell.querySelector('select');
        if (sel) {
            var optTxt = (sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) ? sel.options[sel.selectedIndex].text : '';
            return (String(sel.value || '') + ' ' + String(optTxt || '')).trim().toLowerCase();
        }
        return String(cell.innerText || '').trim().toLowerCase();
    }

    function isNewOrEditingRow(doc, tr, memberCell, cellText) {
        if (!tr) return false;
        // 1) 현재 사용자가 입력 중인 행은 절대 숨기지 않음
        if (doc.activeElement && tr.contains(doc.activeElement)) return true;
        // 2) 신규 등록용 임시 ID/클래스/속성이 있는 행 보호
        var rowSig = [
            tr.id || '',
            tr.className || '',
            tr.getAttribute('data-id') || '',
            tr.getAttribute('data-sale-id') || '',
            tr.getAttribute('data-is-new') || ''
        ].join(' ').toLowerCase();
        if (/\b(new|temp|draft|adding)\b|new_|temp_/.test(rowSig)) return true;
        // 3) 회원번호 칸에 입력창/선택창이 있고 아직 비어 있는 신규 행 보호
        var editable = memberCell && memberCell.querySelector('input, select');
        if (editable && !cellText) return true;
        return false;
    }

    function updateSummaryTotals(scopeEl, table, colIdx) {
        if (!scopeEl || !table) return;
        var ths = table.querySelectorAll('thead th');
        var cvIdx = -1, pvIdx = -1;
        for (var i = 0; i < ths.length; i++) {
            var txt = String(ths[i].innerText || '').trim().toUpperCase();
            if (txt === 'CV') cvIdx = i;
            if (txt === 'PV') pvIdx = i;
        }

        var rows = table.querySelectorAll('tbody tr');
        var visibleCount = 0;
        var sumCv = 0;
        var sumPv = 0;

        for (var r = 0; r < rows.length; r++) {
            var tr = rows[r];
            if (tr.querySelector('td[colspan]') || tr.cells.length <= colIdx) continue;
            if (tr.classList.contains('bs-member-id-hidden-v64') || tr.style.display === 'none') continue;
            visibleCount++;
            if (cvIdx >= 0 && tr.cells[cvIdx]) sumCv += parseNumFromCell(tr.cells[cvIdx]);
            if (pvIdx >= 0 && tr.cells[pvIdx]) sumPv += parseNumFromCell(tr.cells[pvIdx]);
        }

        var nodes = scopeEl.querySelectorAll('div, span, strong, p');
        for (var j = 0; j < nodes.length; j++) {
            var el = nodes[j];
            if (el.children.length > 1) continue;
            var t = String(el.innerText || '');
            if (/조회\s*건수\s*:\s*\d+건/.test(t)) {
                el.innerText = t.replace(/조회\s*건수\s*:\s*\d+건/, '조회 건수: ' + visibleCount + '건');
            } else if (/합계\s*CV\s*:/.test(t) && /합계\s*PV\s*:/.test(t)) {
                el.innerText = '합계 CV: ' + sumCv.toLocaleString('ko-KR') + ' CV / 합계 PV: ' + sumPv.toLocaleString('ko-KR') + ' PV';
            }
        }
    }

    function applyFilterToTable(doc, scopeEl, table, keyword) {
        if (!table) return;
        var colIdx = getMemberIdColIndex(table);
        var q = String(keyword || '').trim().toLowerCase();
        var rows = table.querySelectorAll('tbody tr');

        for (var i = 0; i < rows.length; i++) {
            var tr = rows[i];
            if (tr.querySelector('td[colspan]') || tr.cells.length <= colIdx) continue;

            var cell = tr.cells[colIdx];
            var cellText = getCellMemberText(cell);

            if (!q || isNewOrEditingRow(doc, tr, cell, cellText) || cellText.indexOf(q) !== -1) {
                tr.classList.remove('bs-member-id-hidden-v64');
            } else {
                tr.classList.add('bs-member-id-hidden-v64');
            }
        }

        updateSummaryTotals(scopeEl, table, colIdx);
    }

    function enhanceDocument(doc) {
        if (!doc || !doc.body) return;
        if (doc.querySelector('.bs-member-id-filter-wrap-v64')) return;

        var tables = doc.querySelectorAll('table');
        var targetTable = null;
        for (var i = 0; i < tables.length; i++) {
            var headTxt = String((tables[i].tHead && tables[i].tHead.innerText) || '');
            if (headTxt.indexOf('회원번호') !== -1 && headTxt.indexOf('매출일자') !== -1) {
                targetTable = tables[i];
                break;
            }
        }
        if (!targetTable) return;

        var scopeEl = targetTable.closest('.modal, [id*="modal" i], .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29') || doc.body;
        injectStyle(doc);

        var wrap = doc.createElement('div');
        wrap.className = 'bs-member-id-filter-wrap-v64';
        wrap.style.cssText = [
            'display:inline-flex',
            'align-items:center',
            'gap:5px',
            'padding:3px 8px',
            'background:#0f172a',
            'border:1px solid #475569',
            'border-radius:6px',
            'margin-left:8px'
        ].join(';');

        var label = doc.createElement('span');
        label.innerText = '회원번호';
        label.style.cssText = 'font-size:11.5px; font-weight:700; color:#93c5fd; white-space:nowrap;';

        var input = doc.createElement('input');
        input.type = 'text';
        input.className = 'bs-member-id-filter-input-v64';
        input.placeholder = '회원번호 LIKE 검색 (예: 1199)';
        input.autocomplete = 'off';
        input.style.cssText = [
            'width:155px',
            'height:24px',
            'padding:0 6px',
            'background:#1e293b',
            'border:1px solid #334155',
            'border-radius:4px',
            'color:#f8fafc',
            'font-size:12px',
            'outline:none'
        ].join(';');

        var clearBtn = doc.createElement('button');
        clearBtn.type = 'button';
        clearBtn.innerText = '✕';
        clearBtn.title = '필터 초기화';
        clearBtn.style.cssText = [
            'background:transparent',
            'border:none',
            'color:#94a3b8',
            'font-size:12px',
            'font-weight:700',
            'cursor:pointer',
            'padding:0 3px',
            'display:none'
        ].join(';');

        wrap.appendChild(label);
        wrap.appendChild(input);
        wrap.appendChild(clearBtn);

        var inserted = false;
        var summaryNodes = scopeEl.querySelectorAll('div, span');
        for (var j = 0; j < summaryNodes.length; j++) {
            var sn = summaryNodes[j];
            if (sn.children.length <= 5 && /라인/.test(String(sn.innerText || '')) && /전체/.test(String(sn.innerText || ''))) {
                sn.appendChild(wrap);
                inserted = true;
                break;
            }
        }
        if (!inserted && targetTable.parentElement) {
            var bar = doc.createElement('div');
            bar.style.cssText = 'display:flex; justify-content:flex-end; margin-bottom:6px;';
            bar.appendChild(wrap);
            targetTable.parentElement.insertBefore(bar, targetTable);
        }

        function runFilter() {
            clearBtn.style.display = input.value ? 'inline-block' : 'none';
            applyFilterToTable(doc, scopeEl, targetTable, input.value);
        }

        input.addEventListener('input', runFilter);
        clearBtn.addEventListener('click', function(e) {
            e.preventDefault();
            input.value = '';
            runFilter();
            input.focus();
        });

        var tbody = targetTable.tBodies && targetTable.tBodies[0];
        if (tbody && !tbody._bsMemberIdObserverV64) {
            tbody._bsMemberIdObserverV64 = true;
            var obs = new MutationObserver(function() {
                if (input.value.trim()) {
                    applyFilterToTable(doc, scopeEl, targetTable, input.value);
                }
            });
            obs.observe(tbody, { childList: true });
        }
    }

    function scanAllDocs() {
        enhanceDocument(document);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) enhanceDocument(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocs, 500);
    scanAllDocs();
    console.log('[Cellvia Sim] Sales Search Member ID LIKE Filter (New Row Protected) Loaded: Version-2.0');
})();
// ============================================================================
// [65] 💾 매출 기간 검색 신규매출 DB 직접 저장 + 중복 합산 방지 & 캐시 차단 [Version-5.2]
// ============================================================================
(function initSalesModalDirectDbSaveV5_2() {
    function getAuthToken() {
        return (
            window.authToken ||
            localStorage.getItem('cellvia_auth_token') ||
            localStorage.getItem('authToken') ||
            sessionStorage.getItem('cellvia_auth_token') ||
            sessionStorage.getItem('authToken') ||
            ''
        );
    }

    function getCanvasMode() {
        return window.currentCanvasMode || localStorage.getItem('cellvia_canvas_mode') || 'main';
    }

    function getApiBase() {
        if (window.API_BASE) return String(window.API_BASE).replace(/\/$/, '');
        var host = String(window.location.hostname || '').toLowerCase();
        var port = String(window.location.port || '');
        if ((host === '127.0.0.1' || host === 'localhost') && port && port !== '3005') {
            return 'http://localhost:3005';
        }
        return '';
    }

    function parseCleanNumber(val) {
        var n = Number(String(val || '0').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    // 1) 모든 매출 조회(GET /api/sales) 시 브라우저 캐시 완전 차단 (타임스탬프 + no-store)
    function patchSalesNoCacheFetch(win) {
        if (!win || !win.fetch || win._bsSalesNoCacheV65_52) return;
        win._bsSalesNoCacheV65_52 = true;
        var origFetch = win.fetch.bind(win);

        win.fetch = function(input, init) {
            var isStr = (typeof input === 'string');
            var url = isStr ? input : (input && input.url ? input.url : '');
            var method = String((init && init.method) || (!isStr && input && input.method) || 'GET').toUpperCase();

            if (method === 'GET' && /\/api\/sales/i.test(url)) {
                var sep = url.indexOf('?') !== -1 ? '&' : '?';
                var bustUrl = url + sep + '_t=' + Date.now();
                if (isStr) input = bustUrl;
                init = init ? Object.assign({}, init) : {};
                init.cache = 'no-store';
            }
            return origFetch(input, init);
        };
    }

    function extractNewSaleRowPayload(btn) {
        var row = btn.closest('div, tr, form');
        while (row && row.querySelectorAll('input').length < 3 && row.parentElement) {
            row = row.parentElement;
        }
        if (!row) return null;

        var inputs = Array.prototype.slice.call(row.querySelectorAll('input'));
        var sel = row.querySelector('select');

        var memberId = '';
        var txDate = '';
        var category = sel ? String(sel.value || '매출').trim() : '매출';
        var numericVals = [];

        inputs.forEach(function(inp) {
            var raw = String(inp.value || '').trim();
            var sig = ((inp.id || '') + ' ' + (inp.name || '') + ' ' + (inp.placeholder || '')).toLowerCase();

            if (inp.type === 'date' || /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(raw)) {
                txDate = raw.replace(/\//g, '-');
            } else if (/^(vk|vj)-/i.test(raw) || (/member|회원/.test(sig) && !/cv|pv/.test(sig))) {
                memberId = raw;
            } else if (!memberId && inputs.indexOf(inp) === 0 && raw) {
                memberId = raw;
            } else {
                numericVals.push(parseCleanNumber(raw));
            }
        });

        var cv = numericVals.length >= 1 ? numericVals[0] : 0;
        var pv = numericVals.length >= 2 ? numericVals[1] : cv;

        return {
            row: row,
            payload: {
                member_id: memberId,
                category: category,
                transaction_date: txDate || new Date().toISOString().slice(0, 10),
                cv: cv,
                pv: pv
            }
        };
    }

    function syncMainAppFromDb() {
        // 메모리 중복 추가(unshift) 없이 DB 기준 재로딩만 실행
        var reloaders = ['loadTreeData', 'refreshTreeData', 'loadAllData', 'fetchTreeData'];
        for (var i = 0; i < reloaders.length; i++) {
            if (typeof window[reloaders[i]] === 'function') {
                try {
                    window[reloaders[i]]();
                    return;
                } catch (e) {}
            }
        }
    }

    function clickSearchButtonInModal(doc, startEl) {
        var scope = (startEl && startEl.closest('.modal, [id*="modal" i], .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29')) || doc.body;
        if (!scope) return;
        var btns = scope.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
            var t = String(btns[i].innerText || '').trim();
            if (t === '조회') {
                btns[i].click();
                return;
            }
        }
    }

    function bindDirectSaveHandler(doc) {
        if (!doc || !doc.body || doc._bsDirectSaveBoundV65_52) return;
        doc._bsDirectSaveBoundV65_52 = true;

        doc.addEventListener('click', function(e) {
            var btn = e.target && e.target.closest ? e.target.closest('button') : null;
            if (!btn) return;

            var label = String(btn.innerText || '').trim();
            if (!/등록\s*저장/.test(label)) return;

            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            var extracted = extractNewSaleRowPayload(btn);
            if (!extracted || !extracted.payload.member_id) {
                alert('회원번호를 입력해 주세요.');
                return;
            }

            var p = extracted.payload;
            if (p.cv === 0 && p.pv === 0) {
                alert('CV 또는 PV 금액을 입력해 주세요.');
                return;
            }

            var origText = btn.innerText;
            btn.disabled = true;
            btn.innerText = '저장 중...';

            var headers = {
                'Content-Type': 'application/json',
                'x-canvas-mode': getCanvasMode()
            };
            var token = getAuthToken();
            if (token) headers['x-auth-token'] = token;

            fetch(getApiBase() + '/api/sales/history', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(p)
            })
                .then(function(res) { return res.json(); })
                .then(function(data) {
                    btn.disabled = false;
                    btn.innerText = origText;

                    if (data && data.success && !data.ignored) {
                        syncMainAppFromDb();
                        clickSearchButtonInModal(doc, btn);

                        var dateInputs = doc.querySelectorAll('input[type="date"]');
                        var rangeNote = '';
                        if (dateInputs.length >= 2 && dateInputs[0].value && dateInputs[1].value) {
                            if (p.transaction_date < dateInputs[0].value || p.transaction_date > dateInputs[1].value) {
                                rangeNote = '\n※ 등록일(' + p.transaction_date + ')이 현재 조회기간(' + dateInputs[0].value + ' ~ ' + dateInputs[1].value + ') 밖입니다. 해당 기간으로 이동하거나 [전체기간]을 눌러 확인해 주세요.';
                            }
                        }

                        alert('DB에 신규 매출이 저장되었습니다.\n(' + p.member_id + ' / ' + p.transaction_date + ' / CV: ' + p.cv.toLocaleString('ko-KR') + ')' + rangeNote);
                    } else {
                        alert('DB 저장 실패: ' + ((data && (data.error || data.message)) || '서버 응답 오류'));
                    }
                })
                .catch(function(err) {
                    btn.disabled = false;
                    btn.innerText = origText;
                    alert('DB 저장 통신 오류: ' + err.message);
                });
        }, true);
    }

    function scanAll() {
        patchSalesNoCacheFetch(window);
        bindDirectSaveHandler(document);

        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iWin = iframes[i].contentWindow;
                var iDoc = iframes[i].contentDocument || (iWin && iWin.document);
                if (iWin) patchSalesNoCacheFetch(iWin);
                if (iDoc) bindDirectSaveHandler(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAll, 500);
    scanAll();
    console.log('[Cellvia Sim] Sales Modal Direct DB Save (No Duplicate Sum) Loaded: Version-5.2');
})();
// ============================================================================
// [66] 🎨 매출 기간 검색 모달 UI 컴팩트 패치 (라인 필터 상단 이동 + 중복 체크박스/열 밀림 수정) [Version-4.0]
// ============================================================================
(function initSalesModalUiCompactV4_0() {
    var SEARCH_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
    var SAVE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
    var DELETE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';

    function injectCompactStyle(doc) {
        if (!doc || !doc.head || doc.getElementById('bs-sales-modal-compact-v66')) return;
        var st = doc.createElement('style');
        st.id = 'bs-sales-modal-compact-v66';
        st.textContent = [
            '.bs-icon-btn-v66 { display: inline-flex !important; align-items: center !important; justify-content: center !important; width: 30px !important; height: 28px !important; padding: 0 !important; min-width: 30px !important; vertical-align: middle !important; position: relative !important; }',
            '.bs-nav-icon-btn-v66 { min-width: 28px !important; padding-left: 8px !important; padding-right: 8px !important; }',
            '.bs-chk-td-v66 { text-align: center !important; vertical-align: middle !important; width: 34px !important; }',
            '.bs-line-filter-moved-v66 { display: inline-flex !important; align-items: center !important; gap: 4px !important; margin: 0 6px !important; flex-shrink: 0 !important; }',
            '.bs-sr-only-v66 { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }'
        ].join('\n');
        doc.head.appendChild(st);
    }

    function applyIconButton(btn, svg, labelText) {
        if (!btn || btn.querySelector('svg')) return;
        btn.title = labelText;
        btn.setAttribute('aria-label', labelText);
        btn.innerHTML = svg + '<span class="bs-sr-only-v66">' + labelText + '</span>';
        btn.classList.add('bs-icon-btn-v66');
    }

    function iconizeTableRowButtons(table) {
        if (!table) return;
        var btns = table.querySelectorAll('tbody button');
        for (var i = 0; i < btns.length; i++) {
            var btn = btns[i];
            if (btn.querySelector('svg')) continue;
            var txt = String(btn.innerText || '').trim();
            if (txt === '저장') {
                applyIconButton(btn, SAVE_SVG, '저장');
            } else if (txt === '삭제') {
                applyIconButton(btn, DELETE_SVG, '삭제');
            }
        }
    }

    // 중복 체크박스 제거 및 열 개수(thead vs tbody) 정확히 동기화
    function syncRowCheckboxesAndAlign(doc, table) {
        if (!table || !table.tHead) return;
        var ths = table.querySelectorAll('thead th');
        if (!ths.length) return;

        var headChk = ths[0].querySelector('input[type="checkbox"]');
        if (!headChk) return;

        var rows = table.querySelectorAll('tbody tr');
        for (var i = 0; i < rows.length; i++) {
            var tr = rows[i];
            if (tr.querySelector('td[colspan]') || tr.cells.length === 0) continue;

            // 1) 패치로 추가된 체크박스와 원본 체크박스가 중복된 경우 즉시 제거
            var allChks = tr.querySelectorAll('input[type="checkbox"]');
            if (allChks.length > 1) {
                var extraTds = tr.querySelectorAll('td.bs-chk-td-v66');
                for (var e = 0; e < extraTds.length; e++) {
                    extraTds[e].remove();
                }
                // 그래도 2개 이상이면 첫 번째 중복 체크박스 td 제거
                allChks = tr.querySelectorAll('input[type="checkbox"]');
                while (allChks.length > 1 && tr.cells.length > ths.length) {
                    var dupTd = allChks[0].closest('td');
                    if (dupTd) dupTd.remove();
                    allChks = tr.querySelectorAll('input[type="checkbox"]');
                }
            }

            // 2) 체크박스가 아예 없고 열 개수가 부족한 경우에만 1개 보충
            var hasAnyChk = !!tr.querySelector('input[type="checkbox"]');
            if (!hasAnyChk && tr.cells.length < ths.length) {
                var td = doc.createElement('td');
                td.className = 'bs-chk-td-v66';
                var chk = doc.createElement('input');
                chk.type = 'checkbox';
                chk.className = 'bs-row-select-v66';
                chk.style.cursor = 'pointer';
                td.appendChild(chk);
                tr.insertBefore(td, tr.firstChild);
            }
        }

        if (!headChk.dataset.bsSelectAllBoundV66) {
            headChk.dataset.bsSelectAllBoundV66 = '1';
            headChk.addEventListener('change', function() {
                var checked = headChk.checked;
                var rowChks = table.querySelectorAll('tbody tr input[type="checkbox"]');
                for (var j = 0; j < rowChks.length; j++) {
                    var parentTr = rowChks[j].closest('tr');
                    if (parentTr && parentTr.style.display !== 'none' && !parentTr.classList.contains('bs-member-id-hidden-v64')) {
                        rowChks[j].checked = checked;
                    }
                }
            });
        }
    }

    // 3번째 행의 '라인: 전체 / 좌(A) / 우(B)'를 1번째 행의 '회원명 또는 ID 필터...' 좌측으로 이동
    function moveLineFilterToTopBar(scope) {
        if (!scope) return;

        // 상단 행의 '회원명 또는 ID 필터...' 입력창 탐색
        var filterInput = null;
        var inputs = scope.querySelectorAll('input');
        for (var i = 0; i < inputs.length; i++) {
            var ph = String(inputs[i].placeholder || '');
            if (ph.indexOf('회원명') !== -1 || ph.indexOf('ID 필터') !== -1) {
                filterInput = inputs[i];
                break;
            }
        }
        if (!filterInput || !filterInput.parentElement) return;

        // '전체', '좌(A)', '우(B)' 버튼이 담긴 라인 필터 컨테이너 탐색
        var btns = scope.querySelectorAll('button');
        var lineBtn = null;
        for (var j = 0; j < btns.length; j++) {
            if (btns[j].closest('table')) continue;
            var t = String(btns[j].innerText || '').trim();
            if (t === '좌(A)' || t === '우(B)') {
                lineBtn = btns[j];
                break;
            }
        }
        if (!lineBtn) return;

        // '전체', '좌(A)', '우(B)' 3개 버튼(및 '라인:' 라벨)을 감싸는 가장 가까운 컨테이너 찾기
        var lineWrap = lineBtn.parentElement;
        while (lineWrap && lineWrap !== scope) {
            var txt = String(lineWrap.innerText || '');
            if (txt.indexOf('전체') !== -1 && txt.indexOf('좌(A)') !== -1 && txt.indexOf('우(B)') !== -1) {
                // 조회 건수나 합계까지 포함한 너무 큰 행 전체가 아니라면 이 컨테이너를 이동 대상으로 선택
                if (txt.indexOf('조회 건수') === -1 && txt.indexOf('합계') === -1) {
                    break;
                }
                // 행 전체에 바로 들어있는 경우, 직전 자식 단계에서 멈춤
                lineWrap = lineBtn.parentElement;
                break;
            }
            lineWrap = lineWrap.parentElement;
        }
        if (!lineWrap || lineWrap === scope) return;

        // 이미 필터 입력창 바로 좌측에 있으면 스킵
        if (lineWrap.nextElementSibling === filterInput) return;

        lineWrap.classList.add('bs-line-filter-moved-v66');
        filterInput.parentElement.insertBefore(lineWrap, filterInput);
    }

    // 3번째 행 중복 '회원번호 LIKE 검색' 입력 박스 숨김
    function hideDuplicateMemberLikeFilter(scope) {
        if (!scope) return;
        var inputs = scope.querySelectorAll('input');
        for (var i = 0; i < inputs.length; i++) {
            var ph = String(inputs[i].placeholder || '');
            var id = String(inputs[i].id || '');
            if (ph.indexOf('LIKE') !== -1 || /member.*like/i.test(id)) {
                var wrap = inputs[i].closest('div, label, span');
                if (wrap && wrap !== scope && wrap.querySelectorAll('input').length === 1) {
                    wrap.style.setProperty('display', 'none', 'important');
                } else {
                    inputs[i].style.setProperty('display', 'none', 'important');
                }
            }
        }
    }

    function forceShowNewSaleRow(win, scope, newSaleSaveBtn) {
        var newRow = newSaleSaveBtn.closest('div, form');
        while (newRow && newRow.querySelectorAll('input').length < 3 && newRow.parentElement && newRow.parentElement !== scope) {
            newRow = newRow.parentElement;
        }
        if (!newRow) return;

        newRow.classList.remove('hidden', 'd-none');
        newRow.style.setProperty('display', 'flex', 'important');
        newRow.style.setProperty('align-items', 'center', 'important');
        newRow.style.setProperty('flex-wrap', 'wrap', 'important');
        newRow.style.setProperty('gap', '6px', 'important');

        var p = newRow.parentElement;
        while (p && p !== scope && p !== scope.ownerDocument.body) {
            try {
                if (win.getComputedStyle(p).display === 'none') {
                    p.classList.remove('hidden', 'd-none');
                    p.style.setProperty('display', 'block', 'important');
                }
            } catch (e) {}
            p = p.parentElement;
        }

        var rowBtns = newRow.querySelectorAll('button');
        for (var k = 0; k < rowBtns.length; k++) {
            if (String(rowBtns[k].innerText || '').trim() === '닫기') {
                rowBtns[k].style.setProperty('display', 'none', 'important');
            }
        }
    }

    function enhanceModalDoc(doc, win) {
        if (!doc || !doc.body) return;

        var tables = doc.querySelectorAll('table');
        var targetTable = null;
        for (var i = 0; i < tables.length; i++) {
            var headTxt = String((tables[i].tHead && tables[i].tHead.innerText) || '');
            if (headTxt.indexOf('회원번호') !== -1 && headTxt.indexOf('매출일자') !== -1) {
                targetTable = tables[i];
                break;
            }
        }
        if (!targetTable) return;

        var scope = targetTable.closest('.modal, [id*="modal" i], .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29') || doc.body;
        injectCompactStyle(doc);

        var allBtns = scope.querySelectorAll('button');
        var newSaleToggleBtn = null;
        var newSaleSaveBtn = null;

        for (var j = 0; j < allBtns.length; j++) {
            var b = allBtns[j];
            if (b.closest('table')) continue;
            var lbl = String(b.innerText || '').trim();

            if (/이전/.test(lbl) && !b.dataset.bsNavIconV66) {
                b.dataset.bsNavIconV66 = 'prev';
                b.title = '이전';
                b.setAttribute('aria-label', '이전');
                b.innerText = '◀';
                b.classList.add('bs-nav-icon-btn-v66');
            } else if (/다음/.test(lbl) && !b.dataset.bsNavIconV66) {
                b.dataset.bsNavIconV66 = 'next';
                b.title = '다음';
                b.setAttribute('aria-label', '다음');
                b.innerText = '▶';
                b.classList.add('bs-nav-icon-btn-v66');
            }

            if (lbl === '전체기간') {
                b.style.setProperty('display', 'none', 'important');
            }

            if (lbl === '조회') {
                applyIconButton(b, SEARCH_SVG, '조회');
            }

            if (/신규\s*매출\s*등록/.test(lbl)) {
                newSaleToggleBtn = b;
            }
            if (/등록\s*저장/.test(lbl)) {
                newSaleSaveBtn = b;
                applyIconButton(b, SAVE_SVG, '등록 저장');
            }
        }

        var isSaveVisible = newSaleSaveBtn && newSaleSaveBtn.offsetParent !== null;
        if (newSaleToggleBtn && !isSaveVisible && !newSaleToggleBtn.dataset.bsAutoOpenedV66) {
            newSaleToggleBtn.dataset.bsAutoOpenedV66 = '1';
            newSaleToggleBtn.click();
        }
        if (newSaleToggleBtn) {
            newSaleToggleBtn.style.setProperty('display', 'none', 'important');
        }
        if (newSaleSaveBtn) {
            forceShowNewSaleRow(win || window, scope, newSaleSaveBtn);
        }

        // 라인 필터 상단 이동 + 중복 검색창 제거
        moveLineFilterToTopBar(scope);
        hideDuplicateMemberLikeFilter(scope);

        // 중복 체크박스 정리 + 열 정렬 + 행 버튼 아이콘화
        syncRowCheckboxesAndAlign(doc, targetTable);
        iconizeTableRowButtons(targetTable);

        var tbody = targetTable.tBodies && targetTable.tBodies[0];
        if (tbody && !tbody._bsRowUiObserverV66) {
            tbody._bsRowUiObserverV66 = true;
            var obs = new MutationObserver(function() {
                syncRowCheckboxesAndAlign(doc, targetTable);
                iconizeTableRowButtons(targetTable);
            });
            obs.observe(tbody, { childList: true, subtree: true });
        }
    }

    function scanAllDocs() {
        enhanceModalDoc(document, window);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iWin = iframes[i].contentWindow;
                var iDoc = iframes[i].contentDocument || (iWin && iWin.document);
                if (iDoc) enhanceModalDoc(iDoc, iWin);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocs, 400);
    scanAllDocs();
    console.log('[Cellvia Sim] Sales Modal UI Compact Patch (Move Line Filter + Fix Dup Checkbox) Loaded: Version-4.0');
})();
// ============================================================================
// [67] 📷 매출 기간 검색 모달 이미지 업로드 & 붙여넣기(Ctrl+V) OCR 자동 매출 등록 + 모달 즉시 새로고침 [Version-2.2]
// ============================================================================
(function initSalesImageOcrUploadV2_2() {
    var UPLOAD_IMG_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
    var tesseractLoadPromise = null;

    function getAuthToken() {
        return (
            window.authToken ||
            localStorage.getItem('cellvia_auth_token') ||
            localStorage.getItem('authToken') ||
            sessionStorage.getItem('cellvia_auth_token') ||
            sessionStorage.getItem('authToken') ||
            ''
        );
    }

    function getCanvasMode() {
        return window.currentCanvasMode || localStorage.getItem('cellvia_canvas_mode') || 'main';
    }

    function getApiBase() {
        if (window.API_BASE) return String(window.API_BASE).replace(/\/$/, '');
        var host = String(window.location.hostname || '').toLowerCase();
        var port = String(window.location.port || '');
        if ((host === '127.0.0.1' || host === 'localhost') && port && port !== '3005') {
            return 'http://localhost:3005';
        }
        return '';
    }

    function loadTesseract() {
        if (window.Tesseract) return Promise.resolve(window.Tesseract);
        if (tesseractLoadPromise) return tesseractLoadPromise;

        tesseractLoadPromise = new Promise(function(resolve, reject) {
            var script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
            script.onload = function() {
                if (window.Tesseract) resolve(window.Tesseract);
                else reject(new Error('Tesseract 로드 실패'));
            };
            script.onerror = function() {
                tesseractLoadPromise = null;
                reject(new Error('OCR 라이브러리(CDN)를 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.'));
            };
            document.head.appendChild(script);
        });
        return tesseractLoadPromise;
    }

    function preprocessImageFile(file) {
        return new Promise(function(resolve, reject) {
            var reader = new FileReader();
            reader.onload = function(e) {
                var img = new Image();
                img.onload = function() {
                    var scale = img.width < 1600 ? 2 : 1;
                    var canvas = document.createElement('canvas');
                    canvas.width = img.width * scale;
                    canvas.height = img.height * scale;
                    var ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas);
                };
                img.onerror = function() { reject(new Error('이미지를 읽을 수 없습니다.')); };
                img.src = e.target.result;
            };
            reader.onerror = function() { reject(new Error('파일 읽기 오류')); };
            reader.readAsDataURL(file);
        });
    }

    function parseNum(str) {
        var n = Number(String(str || '0').replace(/[^0-9]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function parseSalesRowsFromText(text) {
        var lines = String(text || '').split(/\r?\n/);
        var results = [];

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;

            var idMatch = line.match(/(V[KJ])[-\s_]?(\d{5,8})/i);
            if (!idMatch) continue;
            var memberId = idMatch[1].toUpperCase() + '-' + idMatch[2];

            var dateMatch = line.match(/(20\d{2})[-./](\d{2})[-./](\d{2})/);
            var txDate = dateMatch
                ? (dateMatch[1] + '-' + dateMatch[2] + '-' + dateMatch[3])
                : new Date().toISOString().slice(0, 10);

            var cvMatch = line.match(/([\d,]+)\s*CV/i);
            var pvMatch = line.match(/([\d,]+)\s*PV/i);
            var cv = cvMatch ? parseNum(cvMatch[1]) : 0;
            var pv = pvMatch ? parseNum(pvMatch[1]) : cv;

            if (cv === 0) {
                var numTokens = line.match(/\b\d{1,3}(?:,\d{3})+\b/g) || [];
                if (numTokens.length >= 2) {
                    cv = parseNum(numTokens[0]);
                    pv = parseNum(numTokens[1]);
                } else if (numTokens.length === 1) {
                    cv = parseNum(numTokens[0]);
                    pv = cv;
                }
            }

            if (cv === 0 && pv === 0) continue;

            var category = /(구독|정기|오토)/.test(line) ? '구독' : '매출';

            results.push({
                member_id: memberId,
                category: category,
                transaction_date: txDate,
                cv: cv,
                pv: pv
            });
        }
        return results;
    }

    // 신규등록 버튼에서 위로 올라가며 테이블(회원번호)과 조회 버튼을 모두 포함한 실제 모달 루트 탐색
    function findSalesModalRoot(triggerBtn, doc) {
        var el = triggerBtn ? triggerBtn.parentElement : null;
        while (el && el !== doc.body) {
            var hasTable = false;
            var tables = el.querySelectorAll('table');
            for (var i = 0; i < tables.length; i++) {
                var headTxt = String((tables[i].tHead && tables[i].tHead.textContent) || '');
                if (headTxt.indexOf('회원번호') !== -1 && headTxt.indexOf('매출일자') !== -1) {
                    hasTable = true;
                    break;
                }
            }
            if (hasTable && findSearchButton(el)) {
                return el;
            }
            el = el.parentElement;
        }
        return doc.body;
    }

    function findSearchButton(scope) {
        if (!scope) return null;
        var btns = scope.querySelectorAll('button');
        for (var j = 0; j < btns.length; j++) {
            var b = btns[j];
            if (b.closest('table')) continue;
            var txt = String(b.textContent || '').trim();
            var title = String(b.title || b.getAttribute('aria-label') || '').trim();
            if (txt === '조회' || title === '조회') {
                return b;
            }
        }
        return null;
    }

    function triggerSearchClick(searchBtn) {
        if (!searchBtn) return;
        try {
            searchBtn.click();
        } catch (e) {
            searchBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        }
    }

    // 모달창만 즉시 새로고침 (조회 기간 자동 확장 + 글로벌 데이터 갱신 + 조회 버튼 재트리거)
    function refreshModalOnly(doc, triggerBtn, savedRows) {
        var modalRoot = findSalesModalRoot(triggerBtn, doc);
        var searchBtn = findSearchButton(modalRoot);

        // 1) 등록한 날짜가 현재 모달 조회 기간 밖이면 자동으로 기간 확장
        if (modalRoot && Array.isArray(savedRows) && savedRows.length > 0) {
            var dateInputs = Array.prototype.slice.call(modalRoot.querySelectorAll('input[type="date"]')).filter(function(inp) {
                return !inp.closest('table');
            });
            if (dateInputs.length >= 2) {
                var startInp = dateInputs[0];
                var endInp = dateInputs[1];
                var minDate = savedRows[0].transaction_date;
                var maxDate = savedRows[0].transaction_date;

                for (var d = 1; d < savedRows.length; d++) {
                    if (savedRows[d].transaction_date < minDate) minDate = savedRows[d].transaction_date;
                    if (savedRows[d].transaction_date > maxDate) maxDate = savedRows[d].transaction_date;
                }

                if (startInp.value && minDate < startInp.value) {
                    startInp.value = minDate;
                    startInp.dispatchEvent(new Event('input', { bubbles: true }));
                    startInp.dispatchEvent(new Event('change', { bubbles: true }));
                }
                if (endInp.value && maxDate > endInp.value) {
                    endInp.value = maxDate;
                    endInp.dispatchEvent(new Event('input', { bubbles: true }));
                    endInp.dispatchEvent(new Event('change', { bubbles: true }));
                }
            }
        }

        // 2) 조회 버튼 즉시 실행
        triggerSearchClick(searchBtn);

        // 3) 메인 계보도/실적 집계 및 전역 매출 데이터 재로딩 후 조회 버튼 한 번 더 실행
        var win = (doc && doc.defaultView) || window;
        var reloaders = ['loadTreeData', 'refreshTreeData', 'loadAllData', 'fetchTreeData'];
        var reloadPromise = null;
        for (var i = 0; i < reloaders.length; i++) {
            var fn = win[reloaders[i]] || window[reloaders[i]];
            if (typeof fn === 'function') {
                try {
                    var ret = fn();
                    if (ret && typeof ret.then === 'function') reloadPromise = ret;
                    break;
                } catch (e) {}
            }
        }

        if (reloadPromise) {
            reloadPromise.then(function() {
                triggerSearchClick(findSearchButton(findSalesModalRoot(triggerBtn, doc)));
            }).catch(function() {});
        } else {
            setTimeout(function() {
                triggerSearchClick(findSearchButton(findSalesModalRoot(triggerBtn, doc)));
            }, 350);
        }
    }

    function handleImageUpload(file, uploadBtn, doc) {
        if (!file || !uploadBtn || uploadBtn.disabled) return;
        var origHtml = uploadBtn.innerHTML;
        uploadBtn.disabled = true;
        uploadBtn.innerHTML = '<span style="font-size:11px;font-weight:700;">...</span>';
        uploadBtn.title = '이미지 분석 중...';

        Promise.all([loadTesseract(), preprocessImageFile(file)])
            .then(function(arr) {
                var Tesseract = arr[0];
                var canvas = arr[1];
                return Tesseract.recognize(canvas, 'kor+eng');
            })
            .then(function(res) {
                var rawText = (res && res.data && res.data.text) ? res.data.text : '';
                console.log('[Sales OCR Raw Text]\n' + rawText);

                var rows = parseSalesRowsFromText(rawText);
                if (!rows.length) {
                    alert('이미지에서 등록할 매출 내역(회원번호, CV/PV)을 찾지 못했습니다.\n선명한 표 이미지로 다시 시도해 주세요.');
                    return;
                }

                var preview = rows.map(function(r, idx) {
                    return (idx + 1) + '. ' + r.transaction_date + ' | ' + r.member_id + ' | ' + r.category +
                        ' | CV: ' + r.cv.toLocaleString('ko-KR') + ' / PV: ' + r.pv.toLocaleString('ko-KR');
                }).join('\n');

                if (!confirm('총 ' + rows.length + '건의 매출이 인식되었습니다.\nDB에 일괄 등록하시겠습니까?\n\n' + preview)) {
                    return;
                }

                var headers = {
                    'Content-Type': 'application/json',
                    'x-canvas-mode': getCanvasMode()
                };
                var token = getAuthToken();
                if (token) headers['x-auth-token'] = token;

                var apiUrl = getApiBase() + '/api/sales/history';
                var savedItems = [];
                var failCount = 0;

                return rows.reduce(function(chain, item) {
                    return chain.then(function() {
                        return fetch(apiUrl, {
                            method: 'POST',
                            headers: headers,
                            body: JSON.stringify(item)
                        })
                            .then(function(r) { return r.json(); })
                            .then(function(data) {
                                if (data && data.success && !data.ignored) savedItems.push(item);
                                else failCount++;
                            })
                            .catch(function() { failCount++; });
                    });
                }, Promise.resolve()).then(function() {
                    // 1차 즉시 모달 갱신
                    refreshModalOnly(doc, uploadBtn, savedItems);

                    // 알림창이 비동기 렌더링을 막지 않도록 알림 후 2차 모달 갱신 보장
                    setTimeout(function() {
                        alert('이미지 매출 일괄 등록 완료!\n성공: ' + savedItems.length + '건' + (failCount ? ' / 실패: ' + failCount + '건' : ''));
                        refreshModalOnly(doc, uploadBtn, savedItems);
                    }, 120);
                });
            })
            .catch(function(err) {
                console.error('[Sales OCR Error]', err);
                alert('이미지 분석 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
            })
            .finally(function() {
                uploadBtn.disabled = false;
                uploadBtn.innerHTML = origHtml;
                uploadBtn.title = '이미지로 매출 자동 등록 (클릭 또는 Ctrl+V 붙여넣기)';
            });
    }

    function bindPasteListenerToDoc(doc) {
        if (!doc || doc._bsOcrPasteBoundV67) return;
        doc._bsOcrPasteBoundV67 = true;

        doc.addEventListener('paste', function(e) {
            var clipboard = e.clipboardData || (doc.defaultView && doc.defaultView.clipboardData);
            if (!clipboard || !clipboard.items) return;

            var imageFile = null;
            for (var i = 0; i < clipboard.items.length; i++) {
                var item = clipboard.items[i];
                if (item && item.type && item.type.indexOf('image/') === 0) {
                    imageFile = item.getAsFile();
                    break;
                }
            }
            if (!imageFile) return;

            var uploadBtn = doc.querySelector('.bs-ocr-upload-btn-v67');
            if (!uploadBtn || uploadBtn.offsetParent === null) return;

            e.preventDefault();
            handleImageUpload(imageFile, uploadBtn, doc);
        });
    }

    function attachUploadButtonToDoc(doc) {
        if (!doc || !doc.body) return;
        bindPasteListenerToDoc(doc);

        var btns = doc.querySelectorAll('button');
        var saveBtn = null;

        for (var i = 0; i < btns.length; i++) {
            if (btns[i].closest('table')) continue;
            var txt = String(btns[i].textContent || btns[i].title || '').trim();
            if (/등록\s*저장/.test(txt)) {
                saveBtn = btns[i];
                break;
            }
        }
        if (!saveBtn || !saveBtn.parentElement) return;
        if (saveBtn.parentElement.querySelector('.bs-ocr-upload-btn-v67')) return;

        var fileInput = doc.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.style.display = 'none';

        var uploadBtn = doc.createElement('button');
        uploadBtn.type = 'button';
        uploadBtn.className = 'bs-ocr-upload-btn-v67 bs-icon-btn-v66';
        uploadBtn.title = '이미지로 매출 자동 등록 (클릭 또는 Ctrl+V 붙여넣기)';
        uploadBtn.setAttribute('aria-label', '이미지로 매출 자동 등록');
        uploadBtn.innerHTML = UPLOAD_IMG_SVG;
        uploadBtn.style.cssText = 'background:#10b981;color:#fff;border:none;border-radius:6px;cursor:pointer;margin-left:4px;display:inline-flex;align-items:center;justify-content:center;width:30px;height:28px;padding:0;vertical-align:middle;';

        uploadBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            fileInput.value = '';
            fileInput.click();
        });

        fileInput.addEventListener('change', function() {
            if (fileInput.files && fileInput.files[0]) {
                handleImageUpload(fileInput.files[0], uploadBtn, doc);
            }
        });

        saveBtn.parentElement.insertBefore(fileInput, saveBtn.nextSibling);
        saveBtn.parentElement.insertBefore(uploadBtn, fileInput.nextSibling);
    }

    function scanAllDocs() {
        attachUploadButtonToDoc(document);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) attachUploadButtonToDoc(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocs, 500);
    scanAllDocs();
    console.log('[Cellvia Sim] Sales Modal Image OCR Upload & Paste + Verified Modal Refresh Loaded: Version-2.2');
})();
// ============================================================================
// [68] 🗑️ 매출 기간 검색 모달 아이콘 버튼 클릭 보정 + DB 직접 삭제 & 즉시 화면 반영 [Version-1.1]
// ============================================================================
(function initSalesModalDirectDbDeleteV1_1() {
    function getAuthToken() {
        return (
            window.authToken ||
            localStorage.getItem('cellvia_auth_token') ||
            localStorage.getItem('authToken') ||
            sessionStorage.getItem('cellvia_auth_token') ||
            sessionStorage.getItem('authToken') ||
            ''
        );
    }

    function getCanvasMode() {
        return window.currentCanvasMode || localStorage.getItem('cellvia_canvas_mode') || 'main';
    }

    function getApiBase() {
        if (window.API_BASE) return String(window.API_BASE).replace(/\/$/, '');
        var host = String(window.location.hostname || '').toLowerCase();
        var port = String(window.location.port || '');
        if ((host === '127.0.0.1' || host === 'localhost') && port && port !== '3005') {
            return 'http://localhost:3005';
        }
        return '';
    }

    function parseNum(val) {
        var n = Number(String(val || '0').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function injectPointerFixStyle(doc) {
        if (!doc || !doc.head || doc.getElementById('bs-icon-pointer-fix-v68')) return;
        var st = doc.createElement('style');
        st.id = 'bs-icon-pointer-fix-v68';
        st.textContent = '.bs-icon-btn-v66 svg, .bs-icon-btn-v66 span { pointer-events: none !important; }';
        doc.head.appendChild(st);
    }

    function extractDirectId(tr, btn) {
        var candidates = [
            btn && btn.dataset && (btn.dataset.id || btn.dataset.saleId || btn.dataset.historyId),
            tr && tr.dataset && (tr.dataset.id || tr.dataset.saleId || tr.dataset.historyId),
            btn && btn.getAttribute('data-id'),
            tr && tr.getAttribute('data-id')
        ];
        for (var i = 0; i < candidates.length; i++) {
            if (candidates[i] && /^\d+$/.test(String(candidates[i]).trim())) {
                return String(candidates[i]).trim();
            }
        }
        var onclickStr = (btn && btn.getAttribute('onclick')) || '';
        var m = onclickStr.match(/(\d{3,})/);
        return m ? m[1] : '';
    }

    function extractRowData(tr) {
        var text = String(tr.innerText || '');
        var idMatch = text.match(/(V[KJ]-\d+)/i);
        var memberId = idMatch ? idMatch[1].toUpperCase() : '';

        var sel = tr.querySelector('select');
        var category = sel ? String(sel.value || '').trim() : '';

        var txDate = '';
        var nums = [];
        var inputs = tr.querySelectorAll('input');
        for (var i = 0; i < inputs.length; i++) {
            if (inputs[i].type === 'checkbox') continue;
            var val = String(inputs[i].value || '').trim();
            if (inputs[i].type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(val)) {
                txDate = val;
            } else if (/^V[KJ]-\d+$/i.test(val)) {
                memberId = val.toUpperCase();
            } else if (val !== '') {
                nums.push(parseNum(val));
            }
        }

        if (!txDate) {
            var dm = text.match(/20\d{2}-\d{2}-\d{2}/);
            if (dm) txDate = dm[0];
        }

        return {
            member_id: memberId,
            category: category,
            transaction_date: txDate,
            cv: nums.length >= 1 ? nums[0] : 0,
            pv: nums.length >= 2 ? nums[1] : (nums.length === 1 ? nums[0] : 0)
        };
    }

    // 전역 메모리 캐시 배열에서 삭제된 ID 즉시 제거
    function removeFromGlobalCaches(targetId) {
        var idStr = String(targetId);
        ['allSalesHistory', 'salesHistoryData', 'salesData', 'globalSalesData', 'currentSalesList'].forEach(function(key) {
            if (Array.isArray(window[key])) {
                window[key] = window[key].filter(function(item) {
                    return !item || String(item.id) !== idStr;
                });
            }
        });
    }

    // 모달 상단 조회 건수 및 합계 CV/PV 즉시 재계산
    function recalcModalSummary(scope, table) {
        if (!scope || !table) return;
        var rows = table.querySelectorAll('tbody tr');
        var count = 0;
        var sumCv = 0;
        var sumPv = 0;

        for (var i = 0; i < rows.length; i++) {
            var tr = rows[i];
            if (tr.style.display === 'none' || tr.classList.contains('bs-member-id-hidden-v64')) continue;
            if (tr.querySelector('td[colspan]') || tr.cells.length === 0) continue;
            var info = extractRowData(tr);
            if (!info.member_id) continue;
            count++;
            sumCv += info.cv;
            sumPv += info.pv;
        }

        var els = scope.querySelectorAll('div, span, p, strong');
        for (var j = 0; j < els.length; j++) {
            if (els[j].children.length > 0) continue;
            var txt = String(els[j].textContent || '');
            if (/조회\s*건수\s*:\s*\d+건/.test(txt)) {
                els[j].textContent = txt.replace(/조회\s*건수\s*:\s*\d+건/, '조회 건수: ' + count + '건');
            } else if (/합계\s*CV\s*:/.test(txt) && /합계\s*PV\s*:/.test(txt)) {
                els[j].textContent = '합계 CV: ' + sumCv.toLocaleString('ko-KR') + ' CV / 합계 PV: ' + sumPv.toLocaleString('ko-KR') + ' PV';
            }
        }
    }

    function refreshAfterDelete(scope) {
        if (scope) {
            var btns = scope.querySelectorAll('button');
            for (var i = 0; i < btns.length; i++) {
                if (btns[i].closest('table')) continue;
                var txt = String(btns[i].textContent || '').trim();
                var title = String(btns[i].title || btns[i].getAttribute('aria-label') || '').trim();
                if (txt === '조회' || title === '조회') {
                    btns[i].click();
                    break;
                }
            }
        }
        var reloaders = ['loadTreeData', 'refreshTreeData', 'loadAllData', 'fetchTreeData'];
        for (var j = 0; j < reloaders.length; j++) {
            if (typeof window[reloaders[j]] === 'function') {
                try { window[reloaders[j]](); break; } catch (e) {}
            }
        }
    }

    function bindDirectDeleteHandler(doc) {
        if (!doc || !doc.body) return;
        injectPointerFixStyle(doc);
        if (doc._bsDirectDeleteBoundV68_11) return;
        doc._bsDirectDeleteBoundV68_11 = true;

        doc.addEventListener('click', function(e) {
            var btn = e.target && e.target.closest ? e.target.closest('button') : null;
            if (!btn || !btn.closest('tbody')) return;

            var label = String(btn.textContent || '').trim();
            var title = String(btn.title || btn.getAttribute('aria-label') || '').trim();
            if (label !== '삭제' && title !== '삭제') return;

            var tr = btn.closest('tr');
            if (!tr) return;

            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            if (btn.disabled) return;
            var rowInfo = extractRowData(tr);
            if (!confirm('이 매출 내역을 DB에서 영구 삭제하시겠습니까?\n(' + rowInfo.member_id + ' / ' + rowInfo.transaction_date + ' / CV: ' + rowInfo.cv.toLocaleString('ko-KR') + ')')) {
                return;
            }

            // tr.remove() 전에 모달 scope와 table 참조를 미리 확보
            var table = tr.closest('table');
            var scope = btn.closest('.modal, [id*="modal" i], .bs-modal-wrap-v36, .bs-inpage-modal-wrap-v29') || doc.body;

            btn.disabled = true;
            var headers = { 'x-canvas-mode': getCanvasMode() };
            var token = getAuthToken();
            if (token) headers['x-auth-token'] = token;

            var apiBase = getApiBase();
            var directId = extractDirectId(tr, btn);
            var resolvedTargetId = '';

            var resolveIdPromise = directId
                ? Promise.resolve(directId)
                : fetch(apiBase + '/api/sales/history?startDate=' + encodeURIComponent(rowInfo.transaction_date) + '&endDate=' + encodeURIComponent(rowInfo.transaction_date) + '&_t=' + Date.now(), {
                    headers: headers,
                    cache: 'no-store'
                })
                    .then(function(r) { return r.json(); })
                    .then(function(d) {
                        var list = Array.isArray(d) ? d : (d.data || d.rows || []);
                        var found = list.find(function(x) {
                            return String(x.member_id || '').toUpperCase() === rowInfo.member_id &&
                                String(x.transaction_date || '').slice(0, 10) === rowInfo.transaction_date &&
                                Number(x.cv || 0) === rowInfo.cv &&
                                (!rowInfo.category || String(x.category || '').trim() === rowInfo.category);
                        });
                        return found ? String(found.id) : '';
                    });

            resolveIdPromise
                .then(function(targetId) {
                    if (!targetId) {
                        throw new Error('DB에서 해당 매출 ID를 찾지 못했습니다.');
                    }
                    resolvedTargetId = targetId;
                    return fetch(apiBase + '/api/sales/history/' + encodeURIComponent(targetId), {
                        method: 'DELETE',
                        headers: headers
                    }).then(function(r) { return r.json(); });
                })
                .then(function(res) {
                    if (res && res.success) {
                        removeFromGlobalCaches(resolvedTargetId);
                        tr.remove();
                        recalcModalSummary(scope, table);
                        setTimeout(function() { refreshAfterDelete(scope); }, 150);
                    } else {
                        btn.disabled = false;
                        alert('DB 삭제 실패: ' + ((res && (res.error || res.message)) || '서버 오류'));
                    }
                })
                .catch(function(err) {
                    btn.disabled = false;
                    alert('삭제 오류: ' + (err && err.message ? err.message : err));
                });
        }, true);
    }

    function scanAllDocs() {
        bindDirectDeleteHandler(document);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) bindDirectDeleteHandler(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocs, 500);
    scanAllDocs();
    console.log('[Cellvia Sim] Sales Modal Direct DB Delete + Instant Visual Sync Loaded: Version-1.1');
})();
// ============================================================================
// [69] 📐 비즈니스 내비게이터 [품위유지 등급 달성 현황] 2줄 헤더 + 카드 정렬 패치 [Version-2.0]
// ============================================================================
(function initNavigatorMaintenanceAlignV2_0() {
    function injectAlignStyle(doc) {
        if (!doc || !doc.head || doc.getElementById('bs-nav-maint-align-v69-2')) return;
        var st = doc.createElement('style');
        st.id = 'bs-nav-maint-align-v69-2';
        st.textContent = [
            '.bs-maint-header-v69 { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; width: 100% !important; margin-bottom: 10px !important; }',
            '.bs-maint-title-wrap-v69 { display: flex !important; flex-direction: column !important; gap: 3px !important; min-width: 0 !important; flex: 1 1 auto !important; }',
            '.bs-maint-title-line1-v69 { font-size: 13px !important; font-weight: 700 !important; line-height: 1.3 !important; white-space: nowrap !important; }',
            '.bs-maint-title-line2-v69 { font-size: 11.5px !important; line-height: 1.3 !important; opacity: 0.9 !important; white-space: nowrap !important; }',
            '.bs-maint-badge-v69 { white-space: nowrap !important; flex-shrink: 0 !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; padding: 5px 10px !important; line-height: 1.2 !important; font-variant-numeric: tabular-nums !important; }',
            '.bs-maint-cards-grid-v69 { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 8px !important; align-items: stretch !important; width: 100% !important; }',
            '.bs-maint-card-v69 { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: flex-start !important; text-align: center !important; padding: 10px 8px !important; min-height: 74px !important; box-sizing: border-box !important; gap: 4px !important; font-variant-numeric: tabular-nums !important; }'
        ].join('\n');
        doc.head.appendChild(st);
    }

    function formatTitleTwoLines(doc, titleEl) {
        if (!titleEl || titleEl.dataset.bsTwoLineV69) return;

        var rawHtml = titleEl.innerHTML || '';
        // '(기준기수:' 앞에서 2줄로 분리 (기존 색상 span 유지)
        var splitIdx = rawHtml.indexOf('(기준기수');
        if (splitIdx === -1) splitIdx = rawHtml.indexOf('기준기수');
        if (splitIdx === -1) return;

        var line1 = rawHtml.slice(0, splitIdx).trim();
        var line2 = rawHtml.slice(splitIdx).trim();

        titleEl.innerHTML =
            '<div class="bs-maint-title-line1-v69">' + line1 + '</div>' +
            '<div class="bs-maint-title-line2-v69">' + line2 + '</div>';
        titleEl.classList.add('bs-maint-title-wrap-v69');
        titleEl.dataset.bsTwoLineV69 = '1';
    }

    function alignMaintenanceSection(doc) {
        if (!doc || !doc.body) return;
        injectAlignStyle(doc);

        // '품위유지 등급 달성 현황' 헤더 행만 정확히 탐색 (카드 영역 포함 컨테이너 제외)
        var divs = doc.querySelectorAll('div');
        for (var i = 0; i < divs.length; i++) {
            var el = divs[i];
            var txt = String(el.textContent || '');
            if (txt.indexOf('품위유지 등급 달성 현황') === -1) continue;
            if (txt.indexOf('달성률') === -1) continue;
            if (txt.indexOf('본인 당기 매출') !== -1 || txt.indexOf('유지 기준') !== -1) continue;

            // 제목 요소와 달성률 배지 요소가 직계 자식인 헤더 행
            if (el.children.length === 2) {
                el.classList.add('bs-maint-header-v69');
                formatTitleTwoLines(doc, el.children[0]);
                el.children[1].classList.add('bs-maint-badge-v69');

                // 하단 3개 카드 그리드만 별도로 탐색해 균등 정렬
                var section = el.parentElement;
                if (section) {
                    var subDivs = section.querySelectorAll('div');
                    for (var j = 0; j < subDivs.length; j++) {
                        var sd = subDivs[j];
                        if (sd.children.length === 3) {
                            var sTxt = String(sd.textContent || '');
                            if (sTxt.indexOf('유지 기준') !== -1 && sTxt.indexOf('부족분') !== -1) {
                                sd.classList.add('bs-maint-cards-grid-v69');
                                for (var k = 0; k < 3; k++) {
                                    sd.children[k].classList.add('bs-maint-card-v69');
                                }
                                break;
                            }
                        }
                    }
                }
                break;
            }
        }
    }

    function scanAllDocs() {
        alignMaintenanceSection(document);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) alignMaintenanceSection(iDoc);
            } catch (e) {}
        }
    }

    setInterval(scanAllDocs, 400);
    scanAllDocs();
    console.log('[Cellvia Sim] Navigator Maintenance Rank Status 2-Line Header Patch Loaded: Version-2.0');
})();
// ============================================================================
// [70] 🔄 매출 등록/삭제 즉시 DOM·메모리 반영 + 내장 삭제함수 후킹 + 재렌더링 덮어쓰기 방지 [Version-7.2]
// ============================================================================
(function initSalesAutoSyncNoCacheV7_2() {
    var syncTimer = null;
    var lastDeletedTr = null;
    var lastDeletedDoc = null;
    var lastDeletedUid = '';
    var lastDeletedKey = '';
    var lastDeleteClickAt = 0;
    var deletedKeys = {};
    var deletedUids = {};

    function getAuthToken() {
        return (
            window.authToken ||
            localStorage.getItem('cellvia_auth_token') ||
            localStorage.getItem('authToken') ||
            sessionStorage.getItem('cellvia_auth_token') ||
            sessionStorage.getItem('authToken') ||
            ''
        );
    }

    function getCanvasMode() {
        return window.currentCanvasMode || localStorage.getItem('cellvia_canvas_mode') || 'main';
    }

    function getApiBase() {
        if (window.API_BASE) return String(window.API_BASE).replace(/\/$/, '');
        var host = String(window.location.hostname || '').toLowerCase();
        var port = String(window.location.port || '');
        if ((host === '127.0.0.1' || host === 'localhost') && port && port !== '3005') {
            return 'http://localhost:3005';
        }
        return '';
    }

    function parseNum(val) {
        var n = Number(String(val || '0').replace(/[^0-9.-]/g, ''));
        return isNaN(n) ? 0 : n;
    }

    function makeRowKey(memberId, txDate, cv, pv) {
        return [
            String(memberId || '').toUpperCase().trim(),
            String(txDate || '').slice(0, 10),
            parseNum(cv),
            parseNum(pv)
        ].join('|');
    }

    function getRowKeyFromTr(tr) {
        if (!tr) return '';
        var memberId = tr.getAttribute('data-member-id') || tr.getAttribute('data-bs-orig-member') || (tr.cells[1] ? tr.cells[1].textContent : '');
        var txDate = tr.getAttribute('data-bs-orig-date') || '';
        var cv = tr.getAttribute('data-bs-orig-cv') || '';
        var pv = tr.getAttribute('data-bs-orig-pv') || '';

        if (!txDate || !cv) {
            var inputs = tr.querySelectorAll('input');
            var nums = [];
            for (var i = 0; i < inputs.length; i++) {
                if (inputs[i].type === 'checkbox') continue;
                var v = String(inputs[i].value || '').trim();
                if (inputs[i].type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(v)) {
                    if (!txDate) txDate = v;
                } else if (v !== '' && /^[\d,.\-]+$/.test(v)) {
                    nums.push(v);
                }
            }
            if (!cv && nums[0]) cv = nums[0];
            if (!pv) pv = nums[1] || cv;
        }
        return makeRowKey(memberId, txDate, cv, pv);
    }

    function collectAllWindowsAndDocs() {
        var list = [{ win: window, doc: document }];
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                var iWin = iframes[i].contentWindow;
                var iDoc = iframes[i].contentDocument || (iWin && iWin.document);
                if (iWin && iDoc) list.push({ win: iWin, doc: iDoc });
            } catch (e) {}
        }
        try {
            if (window.salesSearchPopupWindow && !window.salesSearchPopupWindow.closed && window.salesSearchPopupWindow.document) {
                list.push({ win: window.salesSearchPopupWindow, doc: window.salesSearchPopupWindow.document });
            }
        } catch (e) {}
        return list;
    }

    function findSalesTbody(doc) {
        if (!doc) return null;
        var byId = doc.getElementById('sp-crud-tbody');
        if (byId) return byId;

        var delBtn = doc.querySelector('tbody .btn-row-del');
        if (delBtn && delBtn.closest('tbody')) return delBtn.closest('tbody');

        var tbodies = doc.querySelectorAll('tbody');
        for (var b = 0; b < tbodies.length; b++) {
            var tb = tbodies[b];
            if (tb.offsetParent === null) continue;
            if (/V[KJ]-\d{5,8}/i.test(String(tb.textContent || ''))) return tb;
        }
        return null;
    }

    function resolveMemberName(memberId) {
        var target = String(memberId || '').toUpperCase();
        try {
            if (typeof window.getUniqueMembers === 'function') {
                var members = window.getUniqueMembers() || [];
                for (var i = 0; i < members.length; i++) {
                    var mid = String(members[i].id || members[i].member_id || '').toUpperCase();
                    if (mid === target) return members[i].name || '';
                }
            }
        } catch (e) {}
        return '';
    }

    function bindDeletePointerTracker(doc) {
        if (!doc || doc._bsDelTrackBoundV70_72) return;
        doc._bsDelTrackBoundV70_72 = true;

        function captureTarget(e) {
            var btn = e.target && e.target.closest ? e.target.closest('button.btn-row-del, button[title="삭제"]') : null;
            if (!btn) return;
            var tr = btn.closest('tr');
            if (!tr) return;

            lastDeletedTr = tr;
            lastDeletedDoc = doc;
            lastDeletedUid = tr.getAttribute('data-uid') || '';
            lastDeleteClickAt = Date.now();
            lastDeletedKey = getRowKeyFromTr(tr);
        }

        doc.addEventListener('pointerdown', captureTarget, true);
        doc.addEventListener('mousedown', captureTarget, true);
        doc.addEventListener('click', captureTarget, true);
    }

    function recalcModalSummaryInDoc(doc) {
        if (!doc || !doc.body) return;
        var tbody = findSalesTbody(doc);
        if (!tbody) return;

        var rows = tbody.querySelectorAll('tr');
        var count = 0;
        var sumCv = 0;
        var sumPv = 0;

        for (var i = 0; i < rows.length; i++) {
            var tr = rows[i];
            if (tr.style.display === 'none') continue;
            if (tr.querySelector('td[colspan]') || tr.cells.length === 0) continue;

            var nums = [];
            var inputs = tr.querySelectorAll('input');
            for (var k = 0; k < inputs.length; k++) {
                if (inputs[k].type === 'checkbox' || inputs[k].type === 'date') continue;
                var v = String(inputs[k].value || '').trim();
                if (/^\d{4}-\d{2}-\d{2}$/.test(v) || /^V[KJ]-\d+$/i.test(v)) continue;
                if (v !== '' && /^[\d,.\-]+$/.test(v)) nums.push(parseNum(v));
            }
            count++;
            if (nums.length >= 1) sumCv += nums[0];
            if (nums.length >= 2) sumPv += nums[1];
            else if (nums.length === 1) sumPv += nums[0];
        }

        var els = doc.querySelectorAll('div, span, p, strong');
        for (var j = 0; j < els.length; j++) {
            if (els[j].children.length > 0) continue;
            var txt = String(els[j].textContent || '');
            if (/조회\s*건수\s*:\s*\d+건/.test(txt)) {
                els[j].textContent = txt.replace(/조회\s*건수\s*:\s*\d+건/, '조회 건수: ' + count + '건');
            } else if (/합계\s*CV\s*:/.test(txt) && /합계\s*PV\s*:/.test(txt)) {
                els[j].textContent = '합계 CV: ' + sumCv.toLocaleString('ko-KR') + ' CV / 합계 PV: ' + sumPv.toLocaleString('ko-KR') + ' PV';
            }
        }
    }

    function purgeDeletedRowsFromDom() {
        var now = Date.now();
        collectAllWindowsAndDocs().forEach(function(t) {
            var tbody = findSalesTbody(t.doc);
            if (!tbody) return;
            var removedAny = false;
            var rows = tbody.querySelectorAll('tr');
            for (var i = rows.length - 1; i >= 0; i--) {
                var tr = rows[i];
                var uid = tr.getAttribute('data-uid') || '';
                var key = getRowKeyFromTr(tr);
                var uidExpired = uid && deletedUids[uid] && (now - deletedUids[uid]) < 4000;
                var keyExpired = key && deletedKeys[key] && (now - deletedKeys[key]) < 4000;
                if (uidExpired || keyExpired) {
                    tr.remove();
                    removedAny = true;
                }
            }
            if (removedAny) recalcModalSummaryInDoc(t.doc);
        });
    }

    function insertSavedRowImmediately(reqItem, resData) {
        if (!reqItem || !reqItem.member_id) return;
        var savedId = (resData && (resData.id || (resData.data && resData.data.id))) ? String(resData.id || resData.data.id) : '';
        var memberId = String(reqItem.member_id || '').toUpperCase();
        var memberName = (resData && resData.member_name) || resolveMemberName(memberId);
        var category = String(reqItem.category || '매출').trim();
        var txDate = String(reqItem.transaction_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
        var cv = parseNum(reqItem.cv);
        var pv = parseNum(reqItem.pv !== undefined ? reqItem.pv : cv);
        var uid = 'sale_uid_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);

        var newRecord = {
            id: savedId || uid,
            member_id: memberId,
            member_name: memberName,
            category: category,
            transaction_date: txDate,
            cv: cv,
            pv: pv
        };

        var targets = collectAllWindowsAndDocs();
        targets.forEach(function(t) {
            try {
                if (Array.isArray(t.win.integrated_sales_history)) {
                    t.win.integrated_sales_history.unshift(newRecord);
                }
            } catch (e) {}
        });

        targets.forEach(function(t) {
            var doc = t.doc;
            var tbody = findSalesTbody(doc);
            if (!tbody) return;

            var templateTr = null;
            var existingRows = tbody.querySelectorAll('tr');
            for (var r = 0; r < existingRows.length; r++) {
                if (!existingRows[r].querySelector('td[colspan]') && existingRows[r].cells.length >= 6) {
                    templateTr = existingRows[r];
                    break;
                }
            }

            for (var e = existingRows.length - 1; e >= 0; e--) {
                if (existingRows[e].querySelector('td[colspan]')) existingRows[e].remove();
            }

            if (!templateTr) return;

            var newTr = templateTr.cloneNode(true);
            newTr.style.display = '';
            newTr.setAttribute('data-uid', uid);
            newTr.setAttribute('data-member-id', memberId);
            newTr.setAttribute('data-bs-orig-member', memberId);
            newTr.setAttribute('data-bs-orig-date', txDate);
            newTr.setAttribute('data-bs-orig-cv', String(cv));
            newTr.setAttribute('data-bs-orig-pv', String(pv));
            if (savedId) newTr.setAttribute('data-id', savedId);

            var cb = newTr.querySelector('input[type="checkbox"]');
            if (cb) cb.checked = false;

            if (newTr.cells[1]) newTr.cells[1].textContent = memberId;
            if (newTr.cells[2]) newTr.cells[2].textContent = memberName;

            var sel = newTr.querySelector('select');
            if (sel) sel.value = category;

            var numInputs = [];
            var inputs = newTr.querySelectorAll('input');
            for (var k = 0; k < inputs.length; k++) {
                if (inputs[k].type === 'checkbox') continue;
                var curVal = String(inputs[k].value || '').trim();
                if (inputs[k].type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(curVal)) {
                    inputs[k].value = txDate;
                } else {
                    numInputs.push(inputs[k]);
                }
            }
            if (numInputs[0]) numInputs[0].value = cv.toLocaleString('ko-KR');
            if (numInputs[1]) numInputs[1].value = pv.toLocaleString('ko-KR');

            tbody.insertBefore(newTr, tbody.firstChild);
            recalcModalSummaryInDoc(doc);
        });
    }

    function removeDeletedRowImmediately(sourceTag) {
        var now = Date.now();
        var targetKey = lastDeletedKey;
        var targetUid = lastDeletedUid;

        if (targetKey) deletedKeys[targetKey] = now;
        if (targetUid) deletedUids[targetUid] = now;

        if (targetKey) {
            collectAllWindowsAndDocs().forEach(function(t) {
                try {
                    if (Array.isArray(t.win.integrated_sales_history)) {
                        t.win.integrated_sales_history = t.win.integrated_sales_history.filter(function(item) {
                            if (!item) return false;
                            var k = makeRowKey(
                                item.member_id || item.memberId,
                                item.transaction_date || item.date,
                                item.cv,
                                item.pv !== undefined ? item.pv : item.cv
                            );
                            return k !== targetKey;
                        });
                    }
                } catch (e) {}
            });
        }

        if (lastDeletedTr && lastDeletedTr.parentNode) {
            var doc = lastDeletedDoc || lastDeletedTr.ownerDocument;
            lastDeletedTr.remove();
            recalcModalSummaryInDoc(doc);
        }

        purgeDeletedRowsFromDom();
        // 백그라운드 재렌더링이 이전 행을 되살리는 경우를 방지하기 위해 짧게 2회 재확인
        setTimeout(purgeDeletedRowsFromDom, 250);
        setTimeout(purgeDeletedRowsFromDom, 700);

        lastDeletedTr = null;
        lastDeletedUid = '';
        lastDeleteClickAt = 0;
        console.log('[Cellvia Sim] Instant Delete OK (' + (sourceTag || 'fetch') + '):', targetKey);
    }

    function forceReloadSalesInBackground() {
        if (syncTimer) clearTimeout(syncTimer);
        syncTimer = setTimeout(function() {
            var headers = { 'x-canvas-mode': getCanvasMode() };
            var token = getAuthToken();
            if (token) headers['x-auth-token'] = token;

            var url = getApiBase() + '/api/sales/history?_t=' + Date.now();

            fetch(url, { headers: headers, cache: 'no-store' })
                .then(function(res) {
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    return res.json();
                })
                .then(function(data) {
                    var rawList = Array.isArray(data) ? data : (data.data || data.rows || []);
                    var now = Date.now();
                    var freshList = rawList.filter(function(item) {
                        if (!item) return false;
                        var k = makeRowKey(
                            item.member_id || item.memberId,
                            item.transaction_date || item.date,
                            item.cv,
                            item.pv !== undefined ? item.pv : item.cv
                        );
                        return !(deletedKeys[k] && (now - deletedKeys[k]) < 5000);
                    });

                    collectAllWindowsAndDocs().forEach(function(t) {
                        try { t.win.integrated_sales_history = freshList; } catch (e) {}
                    });

                    if (typeof window.refreshAfterSalesMutation === 'function') {
                        try { window.refreshAfterSalesMutation(); } catch (e) {}
                    }
                    if (typeof window.searchPeriodSales === 'function') {
                        try { window.searchPeriodSales(); } catch (e) {}
                    }
                    purgeDeletedRowsFromDom();
                })
                .catch(function(err) {
                    console.warn('[Cellvia Sim] Direct Sales Sync Error:', err);
                });
        }, 120);
    }

    // 내장 삭제 전역 함수 직접 후킹
    function hookGlobalDeleteFns(win) {
        if (!win || win._bsDelFnHookedV70_72) return;
        win._bsDelFnHookedV70_72 = true;

        ['deleteSalesHistoryRow', 'deleteSaleRecord'].forEach(function(fnName) {
            var orig = win[fnName];
            if (typeof orig !== 'function') return;
            win[fnName] = function() {
                var ret = orig.apply(this, arguments);
                if (ret && typeof ret.then === 'function') {
                    ret.then(function() {
                        removeDeletedRowImmediately(fnName);
                        forceReloadSalesInBackground();
                    }).catch(function() {});
                } else {
                    removeDeletedRowImmediately(fnName);
                    forceReloadSalesInBackground();
                }
                return ret;
            };
        });
    }

    function hookFetchInWindow(win) {
        if (!win || !win.fetch || win._bsSalesFetchHookedV70_72) return;
        win._bsSalesFetchHookedV70_72 = true;

        var origFetch = win.fetch.bind(win);
        win.fetch = function(input, init) {
            var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
            var bodyStr = (init && typeof init.body === 'string') ? init.body : '';
            var isApi = url.indexOf('/api/') !== -1;
            var isSalesApi = url.indexOf('/api/sales') !== -1;

            var recentDeleteClick = lastDeleteClickAt && (Date.now() - lastDeleteClickAt) < 15000;
            var isDeleteReq = isApi && (
                method === 'DELETE' ||
                /delete|remove/i.test(url) ||
                (recentDeleteClick && method !== 'GET' && (/delete|remove/i.test(bodyStr) || isSalesApi))
            );
            var isPostInsertReq = isSalesApi && !isDeleteReq && method === 'POST' && url.indexOf('/history') !== -1;

            var parsedPostBody = null;
            if (isPostInsertReq && bodyStr) {
                try { parsedPostBody = JSON.parse(bodyStr); } catch (e) {}
            }

            if (isSalesApi && method === 'GET' && url.indexOf('/history') !== -1) {
                var sep = url.indexOf('?') !== -1 ? '&' : '?';
                var freshUrl = url.indexOf('_t=') !== -1 ? url : (url + sep + '_t=' + Date.now());
                var mergedHeaders = new win.Headers((init && init.headers) || (input && input.headers) || {});
                var token = getAuthToken();
                if (token && !mergedHeaders.has('x-auth-token')) mergedHeaders.set('x-auth-token', token);
                if (!mergedHeaders.has('x-canvas-mode')) mergedHeaders.set('x-canvas-mode', getCanvasMode());
                var nextInit = Object.assign({}, init || {}, { headers: mergedHeaders, cache: 'no-store' });
                input = typeof input === 'string' ? freshUrl : new win.Request(freshUrl, input);
                init = nextInit;
            }

            var promise = origFetch(input, init);

            if (isApi && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
                promise.then(function(res) {
                    if (!res || !res.ok) return;
                    if (isDeleteReq) {
                        removeDeletedRowImmediately('fetch:' + method);
                        forceReloadSalesInBackground();
                    } else if (isPostInsertReq && parsedPostBody) {
                        res.clone().json().then(function(resData) {
                            if (resData && resData.success !== false && !resData.ignored) {
                                insertSavedRowImmediately(parsedPostBody, resData);
                            }
                        }).catch(function() {
                            insertSavedRowImmediately(parsedPostBody, null);
                        });
                        forceReloadSalesInBackground();
                    } else if (isSalesApi) {
                        forceReloadSalesInBackground();
                    }
                }).catch(function() {});
            }

            return promise;
        };
    }

    function scanWindows() {
        hookFetchInWindow(window);
        hookGlobalDeleteFns(window);
        bindDeletePointerTracker(document);
        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                if (iframes[i].contentWindow) {
                    hookFetchInWindow(iframes[i].contentWindow);
                    hookGlobalDeleteFns(iframes[i].contentWindow);
                }
                var iDoc = iframes[i].contentDocument || (iframes[i].contentWindow && iframes[i].contentWindow.document);
                if (iDoc) bindDeletePointerTracker(iDoc);
            } catch (e) {}
        }
    }

    scanWindows();
    setInterval(scanWindows, 500);
    console.log('[Cellvia Sim] Sales Modal Instant Insert+Delete + Re-render Guard Loaded: Version-7.2');
})();
// ============================================================================
// [71] 📧 배지 파트너 리포트 자동 메일 - 기수 마감 3일 전(12일 / 말일-3일) 추가 + 특정 지정일 제거 [Version-1.1]
// ============================================================================
(function initBadgeMailPeriodD3PatchV1_1() {
    function getNextPeriodD3Iso() {
        var now = new Date();
        var y = now.getFullYear();
        var m = now.getMonth(); // 0~11
        var d = now.getDate();

        var lastDay = new Date(y, m + 1, 0).getDate();
        var firstHalfD3 = 12;           // 전반기(1~15일) 마감 3일 전
        var secondHalfD3 = lastDay - 3; // 후반기(16~말일) 마감 3일 전

        var targetDate;
        if (d <= firstHalfD3) {
            targetDate = new Date(y, m, firstHalfD3);
        } else if (d <= secondHalfD3) {
            targetDate = new Date(y, m, secondHalfD3);
        } else {
            targetDate = new Date(y, m + 1, firstHalfD3);
        }

        var yy = targetDate.getFullYear();
        var mm = String(targetDate.getMonth() + 1).padStart(2, '0');
        var dd = String(targetDate.getDate()).padStart(2, '0');
        return yy + '-' + mm + '-' + dd;
    }

    function enhanceBadgeMailModal() {
        var modal = document.getElementById('bs-badge-mail-modal');
        if (!modal || modal._bsPeriodD3PatchedV11) return;

        var typeSel = modal.querySelector('#bs-bm-type');
        if (!typeSel) return;
        modal._bsPeriodD3PatchedV11 = true;

        // 1) '특정 지정일 (1회)' 옵션 제거
        var specificOpt = typeSel.querySelector('option[value="specific"]');
        if (specificOpt) specificOpt.remove();

        // 2) '기수 마감 3일 전' 옵션 추가
        if (!typeSel.querySelector('option[value="period_d3"]')) {
            var opt = document.createElement('option');
            opt.value = 'period_d3';
            opt.textContent = '기수 마감 3일 전 (매월 12일 / 말일-3일)';
            typeSel.insertBefore(opt, typeSel.firstChild);
        }

        var dateInput = modal.querySelector('input[type="date"]');
        var infoEl = document.createElement('div');
        infoEl.id = 'bs-bm-d3-info';
        infoEl.style.cssText = 'display:none; margin-top:4px; padding:6px 8px; border-radius:6px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#6ee7b7; font-size:11px; line-height:1.4;';
        if (dateInput && dateInput.parentNode) {
            dateInput.parentNode.appendChild(infoEl);
        }

        function syncPeriodD3UI() {
            // 기존 저장값이 specific이거나 비어 있으면 period_d3로 자동 전환
            if (!typeSel.value || typeSel.value === 'specific') {
                typeSel.value = 'period_d3';
            }

            var isD3 = typeSel.value === 'period_d3';
            if (isD3) {
                var nextIso = getNextPeriodD3Iso();
                if (dateInput) {
                    dateInput.value = nextIso;
                    dateInput.readOnly = true;
                    dateInput.style.opacity = '0.75';
                }
                infoEl.style.display = 'block';
                infoEl.textContent = '자동 발송 규칙: 전반기(매월 12일) · 후반기(매월 말일-3일) 지정 시각 발송 (다음 예정일: ' + nextIso + ')';
            } else {
                if (dateInput) {
                    dateInput.readOnly = false;
                    dateInput.style.opacity = '1';
                }
                infoEl.style.display = 'none';
            }
        }

        typeSel.addEventListener('change', syncPeriodD3UI);
        syncPeriodD3UI();
        // 기존 저장값 로드 직후에도 UI 동기화
        setTimeout(syncPeriodD3UI, 200);
        setTimeout(syncPeriodD3UI, 600);
    }

    var obs = new MutationObserver(function() {
        enhanceBadgeMailModal();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    enhanceBadgeMailModal();

    console.log('[Cellvia Sim] Badge Report Mail Period D-3 Option Patch (Specific Removed) Loaded: Version-1.1');
})();
// ============================================================================
// [72] ⚙️ 표시 설정 - 최초매출일/최종매출일 토글 복구 + 최종매출일 기본 선택 [Version-1.1]
// ============================================================================
(function initFirstLastSalesToggleFixV1_1() {
    var TARGET_IDS = ['chk-firstSales', 'chk-lastSales'];
    var userToggled = false;
    var defaultApplied = false;

    function triggerDisplayRefresh(input) {
        try {
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e) {}

        var refreshFns = [
            'updateDisplaySettings',
            'applyDisplaySettings',
            'saveDisplaySettings',
            'renderTree',
            'drawTree',
            'renderOrgChart'
        ];
        for (var i = 0; i < refreshFns.length; i++) {
            var fn = window[refreshFns[i]];
            if (typeof fn === 'function') {
                try { fn(); } catch (e) {}
            }
        }
    }

    function applyDefaultLastSalesOnly() {
        if (userToggled) return;
        var firstChk = document.getElementById('chk-firstSales');
        var lastChk = document.getElementById('chk-lastSales');
        if (!firstChk || !lastChk) return;

        var changed = false;
        if (firstChk.checked !== false) {
            firstChk.checked = false;
            changed = true;
        }
        if (lastChk.checked !== true) {
            lastChk.checked = true;
            changed = true;
        }

        if (changed || !defaultApplied) {
            defaultApplied = true;
            triggerDisplayRefresh(lastChk);
        }
    }

    function bindSalesDateCheckboxes() {
        TARGET_IDS.forEach(function(id) {
            var input = document.getElementById(id);
            if (!input || input._bsSalesToggleFixedV11) return;
            input._bsSalesToggleFixedV11 = true;

            input.disabled = false;
            input.style.pointerEvents = 'auto';
            input.style.cursor = 'pointer';

            var label = input.closest('label') || document.querySelector('label[for="' + id + '"]');
            if (label) {
                label.style.pointerEvents = 'auto';
                label.style.cursor = 'pointer';
                label.addEventListener('click', function(e) {
                    userToggled = true;
                    e.stopPropagation();
                    if (e.target !== input) {
                        e.preventDefault();
                        input.checked = !input.checked;
                        triggerDisplayRefresh(input);
                    }
                }, true);
            }

            input.addEventListener('click', function(e) {
                userToggled = true;
                e.stopPropagation();
                setTimeout(function() {
                    triggerDisplayRefresh(input);
                }, 0);
            }, true);
        });

        if (!defaultApplied) {
            applyDefaultLastSalesOnly();
        }
    }

    var obs = new MutationObserver(function() {
        bindSalesDateCheckboxes();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    bindSalesDateCheckboxes();

    // 초기 설정 로드 직후 덮어쓰기 방지용 재적용 (사용자가 직접 클릭하기 전까지만)
    setTimeout(applyDefaultLastSalesOnly, 300);
    setTimeout(applyDefaultLastSalesOnly, 800);

    console.log('[Cellvia Sim] Display Settings First/Last Sales Toggle + Default LastSales Loaded: Version-1.1');
})();
// ============================================================================
// [73] 🔒 가상모드(최상단 기준 카드) 추가·삭제 후 유지 및 화면 중앙 자동 복구 패치 [Version-1.2]
// ============================================================================
(function initVirtualModeSubtreeLockV1_2() {
    var STORAGE_ROOT_KEY = 'bs_saved_custom_root_id';
    var isApplying = false;
    var reapplyTimer = null;
    var followUpTimer = null;

    function normId(val) {
        if (!val) return '';
        return String(val).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function getActiveVirtualRootId() {
        var id = window.customTopRootId;
        if (!id) {
            try {
                id = localStorage.getItem(STORAGE_ROOT_KEY);
            } catch (e) {}
        }
        return id ? String(id).trim() : '';
    }

    function findCardElementById(memberId) {
        if (!memberId) return null;
        var exact = document.getElementById('card_' + memberId);
        if (exact) return exact;

        var targetNorm = normId(memberId);
        var found = null;
        document.querySelectorAll('.node-card[id^="card_"]').forEach(function(c) {
            if (!found && normId(c.id.replace(/^card_/, '')) === targetNorm) {
                found = c;
            }
        });
        return found;
    }

    function reapplyVirtualIsolation(shouldRecenter) {
        if (isApplying) return;
        var rootId = getActiveVirtualRootId();
        if (!rootId) return;
        if (typeof window.isolateSubtreeInDOM !== 'function') return;

        isApplying = true;
        try {
            window.customTopRootId = rootId;
            var ok = window.isolateSubtreeInDOM(rootId);
            if (ok) {
                if (typeof window.updateHeaderLineCount === 'function') {
                    window.updateHeaderLineCount(rootId);
                }
                if (typeof window.updateVirtualModeBtnState === 'function') {
                    window.updateVirtualModeBtnState();
                }

                // 삭제/추가로 DOM 크기가 변한 뒤 화면 밖으로 밀리지 않도록 기준 카드 중앙 재정렬
                if (shouldRecenter && typeof window.centerSpecificCardAsRoot === 'function') {
                    var targetCardEl = findCardElementById(rootId);
                    if (targetCardEl) {
                        window.centerSpecificCardAsRoot(targetCardEl);
                    }
                }
            }
        } catch (e) {
            console.warn('[Cellvia Sim] Virtual mode reapply warning:', e);
        } finally {
            isApplying = false;
        }
    }

    function scheduleReapply() {
        if (!getActiveVirtualRootId()) return;
        clearTimeout(reapplyTimer);
        clearTimeout(followUpTimer);
        reapplyTimer = setTimeout(function() { reapplyVirtualIsolation(true); }, 40);
        followUpTimer = setTimeout(function() { reapplyVirtualIsolation(true); }, 260);
    }

    // 1) 계보도 재렌더링 함수(renderTree 등) 실행 후 가상모드 + 중앙 정렬 자동 복원
    function hookTreeRenderFunctions() {
        ['renderTree', 'drawTree', 'renderOrgChart'].forEach(function(fnName) {
            var orig = window[fnName];
            if (typeof orig !== 'function' || orig._bsVirtualPersistV73_12) return;

            var wrapped = function() {
                var result = orig.apply(this, arguments);
                if (getActiveVirtualRootId()) {
                    reapplyVirtualIsolation(true);
                    scheduleReapply();
                }
                return result;
            };
            wrapped._bsVirtualPersistV73_12 = true;
            window[fnName] = wrapped;
        });
    }

    // 2) #tree-root 내부 DOM이 카드 추가·삭제로 변경될 때 자동 복원
    function attachTreeRootObserver() {
        var treeRoot = document.getElementById('tree-root') || document.querySelector('.tree');
        if (!treeRoot || treeRoot._bsVirtualObsAttachedV73_12) return;
        treeRoot._bsVirtualObsAttachedV73_12 = true;

        var observer = new MutationObserver(function(mutations) {
            if (isApplying || !getActiveVirtualRootId()) return;
            for (var i = 0; i < mutations.length; i++) {
                if (mutations[i].type === 'childList' && (mutations[i].addedNodes.length > 0 || mutations[i].removedNodes.length > 0)) {
                    scheduleReapply();
                    break;
                }
            }
        });
        observer.observe(treeRoot, { childList: true, subtree: true });
    }

    hookTreeRenderFunctions();
    attachTreeRootObserver();

    setInterval(function() {
        hookTreeRenderFunctions();
        attachTreeRootObserver();
    }, 500);

    console.log('[Cellvia Sim] Virtual Mode Subtree Persistence + Auto-Center Loaded: Version-1.2');
})();
// ============================================================================
// [74] ⚠️ 디렉터 이상 당기 수당 발생 + 당기 매출 없음 우측 상단 요약 버튼 · 바로가기 · 메일 포함 [Version-1.9]
// ============================================================================
(function initDirectorBonusNoSalesAlertV1_9() {
    if (window._bsDirectorBonusNoSalesV74_19) return;
    window._bsDirectorBonusNoSalesV74_19 = true;

    var LOWER_RANKS = ['GUEST', 'MEMBER', 'MANIA', 'NONE', 'GENERAL', '일반', '게스트', '멤버', '매니아', '비회원', ''];
    var cachedTargets = [];
    var lastScannedTermKey = '';
    var isScanning = false;
    var scanApiCache = {};

    function normId(val) {
        if (!val) return '';
        return String(val).trim().toLowerCase().replace(/^v[kj]-?0*/, '');
    }

    function isDirectorOrAbove(rankVal) {
        var r = String(rankVal || '').trim().toUpperCase();
        if (!r || LOWER_RANKS.indexOf(r) !== -1) return false;
        return /DIRECTOR|디렉터|SAPPHIRE|사파이어|RUBY|루비|EMERALD|에메랄드|DIAMOND|다이아|CROWN|크라운|ROYAL|로얄|MASTER|마스터|EXECUTIVE|PRESIDENT|AMBASSADOR/.test(r);
    }

    function getCurrentTermRange() {
        var dateInputs = Array.from(document.querySelectorAll('input[type="date"], input[type="text"]')).filter(function(inp) {
            return /^\d{4}-\d{2}-\d{2}$/.test(String(inp.value || '').trim());
        });
        if (dateInputs.length >= 2) {
            var d1 = String(dateInputs[0].value).trim();
            var d2 = String(dateInputs[1].value).trim();
            return d1 <= d2 ? { start: d1, end: d2 } : { start: d2, end: d1 };
        }
        var now = new Date();
        var y = now.getFullYear();
        var m = String(now.getMonth() + 1).padStart(2, '0');
        var lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
        return now.getDate() <= 15
            ? { start: y + '-' + m + '-01', end: y + '-' + m + '-15' }
            : { start: y + '-' + m + '-16', end: y + '-' + m + '-' + String(lastDay).padStart(2, '0') };
    }

    // 스캔 중 중복 API 호출(sales, matching-overrides)을 1회만 실행하도록 캐시 키 정규화
    function getCacheableScanUrlKey(url) {
        var s = String(url || '');
        if (!/\/(sales|matching-overrides)(\?|$)/i.test(s)) return '';
        return s.replace(/([?&])_t=\d+/g, '$1').replace(/[?&]+$/, '');
    }

    // XHR 캐시 훅 (스캔 중에만 동작)
    if (window.XMLHttpRequest && !window._bsDirectorScanXhrV74_19) {
        window._bsDirectorScanXhrV74_19 = true;
        var origOpen = XMLHttpRequest.prototype.open;
        var origSend = XMLHttpRequest.prototype.send;

        XMLHttpRequest.prototype.open = function(method, url) {
            this._bsMethodV74 = String(method || 'GET').toUpperCase();
            this._bsUrlV74 = String(url || '');
            return origOpen.apply(this, arguments);
        };

        XMLHttpRequest.prototype.send = function() {
            var xhr = this;
            if (isScanning && xhr._bsMethodV74 === 'GET') {
                var key = getCacheableScanUrlKey(xhr._bsUrlV74);
                if (key) {
                    if (scanApiCache[key]) {
                        var hit = scanApiCache[key];
                        setTimeout(function() {
                            try {
                                Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });
                                Object.defineProperty(xhr, 'status', { value: hit.status, configurable: true });
                                Object.defineProperty(xhr, 'responseText', { value: hit.text, configurable: true });
                                Object.defineProperty(xhr, 'response', { value: hit.text, configurable: true });
                            } catch (e) {}
                            if (typeof xhr.onreadystatechange === 'function') xhr.onreadystatechange();
                            if (typeof xhr.onload === 'function') xhr.onload();
                            xhr.dispatchEvent(new Event('readystatechange'));
                            xhr.dispatchEvent(new Event('load'));
                        }, 0);
                        return;
                    }
                    xhr.addEventListener('load', function() {
                        if (isScanning && xhr.status >= 200 && xhr.status < 300) {
                            scanApiCache[key] = { status: xhr.status, text: xhr.responseText };
                        }
                    });
                }
            }
            return origSend.apply(this, arguments);
        };
    }

    function buildCurrentTermSalesSet(term) {
        var set = {};
        var salesPools = [window.allSalesData, window.integrated_sales_history, window.simSales, window.currentSalesData];
        for (var i = 0; i < salesPools.length; i++) {
            var arr = salesPools[i];
            if (!Array.isArray(arr) || arr.length === 0) continue;
            for (var j = 0; j < arr.length; j++) {
                var s = arr[j];
                if (!s) continue;
                var sDate = String(s.transaction_date || s.sales_date || s.date || s.salesDate || s.order_date || s.created_at || '').slice(0, 10);
                if (sDate >= term.start && sDate <= term.end) {
                    var cv = Number(s.cv || 0);
                    var pv = Number(s.pv || 0);
                    var amt = Number(s.amount || s.price || 0);
                    if (cv > 0 || pv > 0 || amt > 0) {
                        var sId = s.member_id || s.memberId || s.id;
                        if (sId) set[normId(sId)] = true;
                    }
                }
            }
            return set;
        }
        return set;
    }

    function extractBonusAmount(obj, term) {
        if (obj == null) return 0;
        if (typeof obj === 'number') return isNaN(obj) ? 0 : obj;

        if (Array.isArray(obj)) {
            var sum = 0;
            for (var i = 0; i < obj.length; i++) {
                var row = obj[i];
                if (!row || typeof row !== 'object') continue;
                var rowStart = String(row.startDate || row.start_date || row.start || row.periodStart || '').slice(0, 10);
                var rowEnd = String(row.endDate || row.end_date || row.end || row.periodEnd || '').slice(0, 10);
                var match = true;
                if (term && (rowStart || rowEnd)) {
                    match = (!rowStart || rowStart <= term.end) && (!rowEnd || rowEnd >= term.start);
                }
                if (match) sum += extractBonusAmount(row, null);
            }
            return sum;
        }

        if (typeof obj === 'object') {
            var totalKeys = ['totalBonus', 'total_bonus', 'totalAllowance', 'total', 'sum', 'grandTotal', 'bonusTotal', 'amount'];
            for (var k = 0; k < totalKeys.length; k++) {
                var v = Number(obj[totalKeys[k]]);
                if (!isNaN(v) && v > 0) return v;
            }
            var partKeys = [
                'directBonus', 'direct_bonus', 'recommendBonus', 'teamBonus', 'team_bonus',
                'matchingBonus', 'matching_bonus', 'maintBonus', 'maintenanceBonus', 'maintenance_bonus',
                'carBonus', 'car_bonus', 'fastPowerBonus', 'fast_power_bonus'
            ];
            var partSum = 0;
            for (var p = 0; p < partKeys.length; p++) {
                var pv = Number(obj[partKeys[p]]);
                if (!isNaN(pv) && pv > 0) partSum += pv;
            }
            if (partSum > 0) return partSum;

            var nested = obj.rows || obj.periods || obj.data || obj.summary || obj.list;
            if (nested) return extractBonusAmount(nested, term);
        }
        return 0;
    }

    function injectNoSalesSummaryCSS() {
        var st = document.getElementById('bs-director-no-sales-css-v74');
        if (!st) {
            st = document.createElement('style');
            st.id = 'bs-director-no-sales-css-v74';
            document.head.appendChild(st);
        }
        st.textContent = [
            '#bs-no-sales-summary-btn { position: fixed !important; top: 108px !important; right: 24px !important; z-index: 999970 !important; background: linear-gradient(135deg, #dc2626, #ea580c) !important; color: #fff !important; border: 1px solid #fde047 !important; border-radius: 999px !important; padding: 6px 12px !important; font-size: 12px !important; font-weight: 800 !important; cursor: pointer !important; box-shadow: 0 4px 14px rgba(0,0,0,0.55) !important; display: flex !important; align-items: center !important; gap: 5px !important; }',
            '#bs-no-sales-summary-pop { position: fixed !important; top: 146px !important; right: 24px !important; z-index: 999975 !important; width: 290px !important; max-height: 320px !important; overflow-y: auto !important; background: #1f2937 !important; border: 1px solid #f59e0b !important; border-radius: 10px !important; padding: 10px !important; color: #fff !important; box-shadow: 0 12px 30px rgba(0,0,0,0.75) !important; }'
        ].join('\n');
    }

    function jumpToPartnerCard(memberId) {
        if (typeof window.panToMemberCard === 'function') {
            window.panToMemberCard(memberId);
            return;
        }
        var card = document.getElementById('card_' + memberId);
        if (!card) {
            var targetNorm = normId(memberId);
            document.querySelectorAll('.node-card[id^="card_"]').forEach(function(c) {
                if (!card && normId(c.id.replace(/^card_/, '')) === targetNorm) card = c;
            });
        }
        if (card && typeof window.centerSpecificCardAsRoot === 'function') {
            window.centerSpecificCardAsRoot(card);
        }
    }

    function renderSummaryFloatingButton(targets) {
        injectNoSalesSummaryCSS();

        // 기존 카드 배지 흔적이 남아 있다면 정리
        document.querySelectorAll('.bs-no-sales-alert-pill').forEach(function(el) { el.remove(); });
        document.querySelectorAll('.node-card.bs-director-no-sales-card').forEach(function(el) {
            el.classList.remove('bs-director-no-sales-card');
        });

        var oldBtn = document.getElementById('bs-no-sales-summary-btn');
        var oldPop = document.getElementById('bs-no-sales-summary-pop');
        if (oldBtn) oldBtn.remove();
        if (oldPop) oldPop.remove();

        if (!targets || !targets.length) return;

        var btn = document.createElement('button');
        btn.id = 'bs-no-sales-summary-btn';
        btn.type = 'button';
        btn.textContent = '⚠️ 본인당기매출없음 (' + targets.length + '명)';
        btn.title = '디렉터 이상 당기 수당 발생 · 당기 매출 없음 파트너 목록 보기';

        btn.onclick = function(e) {
            e.stopPropagation();
            var existing = document.getElementById('bs-no-sales-summary-pop');
            if (existing) {
                existing.remove();
                return;
            }
            var pop = document.createElement('div');
            pop.id = 'bs-no-sales-summary-pop';
            pop.onclick = function(ev) { ev.stopPropagation(); };

            var html = '<div style="font-size:12px;font-weight:800;color:#fbbf24;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">' +
                '<span>⚠️ 당기 수당 발생 · 매출 없음 (' + targets.length + '명)</span>' +
                '<button type="button" id="bs-no-sales-pop-close" style="background:none;border:none;color:#9ca3af;cursor:pointer;font-weight:bold;">✕</button>' +
                '</div>';

            targets.forEach(function(t) {
                html += '<div data-jump-id="' + t.id + '" style="padding:7px 8px;margin-bottom:5px;background:#111827;border:1px solid #374151;border-radius:6px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
                    '<div><strong style="color:#fff;">' + t.name + '</strong> <span style="color:#60a5fa;font-size:11px;">' + t.id + '</span><br><span style="color:#fbbf24;font-size:10.5px;">' + t.rank + '</span></div>' +
                    '<div style="text-align:right;color:#f87171;font-weight:800;font-size:11.5px;">' + Math.round(t.bonus).toLocaleString() + '원</div>' +
                    '</div>';
            });

            pop.innerHTML = html;
            document.body.appendChild(pop);

            var closeBtn = document.getElementById('bs-no-sales-pop-close');
            if (closeBtn) closeBtn.onclick = function() { pop.remove(); };

            pop.querySelectorAll('[data-jump-id]').forEach(function(row) {
                row.onclick = function() {
                    jumpToPartnerCard(row.getAttribute('data-jump-id'));
                    pop.remove();
                };
            });
        };

        document.body.appendChild(btn);
    }

    async function runDirectorScanOnce(force) {
        if (isScanning) return;

        var pool = typeof window.getUniqueMembers === 'function'
            ? window.getUniqueMembers()
            : (Array.isArray(window.flatMembersData) ? window.flatMembersData : []);
        if (!pool.length) return;

        var term = getCurrentTermRange();
        var termKey = term.start + '~' + term.end;
        if (!force && lastScannedTermKey === termKey) {
            renderSummaryFloatingButton(cachedTargets);
            return;
        }

        isScanning = true;
        scanApiCache = {};
        try {
            var salesSet = buildCurrentTermSalesSet(term);
            var candidates = pool.filter(function(m) {
                var rank = m.rank_name || m.rank || m.title || '';
                if (!isDirectorOrAbove(rank)) return false;
                var mId = m.member_id || m.id || m.memberId || '';
                return mId && !salesSet[normId(mId)];
            });

            var prevSelectedId = window.currentSelectedId;
            var found = [];

            for (var i = 0; i < candidates.length; i++) {
                var m = candidates[i];
                var mId = m.member_id || m.id || m.memberId || '';
                var bonus = 0;

                if (typeof window.calculateLocalPerformance === 'function') {
                    try {
                        var res = await window.calculateLocalPerformance(mId);
                        bonus = extractBonusAmount(res, term)
                            || extractBonusAmount(window.perfData, term)
                            || extractBonusAmount(window.currentPerfData, term);
                    } catch (e) {}
                }

                if (bonus > 0) {
                    found.push({
                        id: mId,
                        name: m.name || m.member_name || '-',
                        rank: String(m.rank_name || m.rank || m.title || '').toUpperCase(),
                        bonus: bonus,
                        termStart: term.start,
                        termEnd: term.end
                    });
                }
            }

            if (prevSelectedId && typeof window.calculateLocalPerformance === 'function') {
                try { await window.calculateLocalPerformance(prevSelectedId); } catch (e) {}
            }

            cachedTargets = found;
            lastScannedTermKey = termKey;
            renderSummaryFloatingButton(cachedTargets);
            console.log('[Cellvia Sim] Director+ No-Sales Scan Done (' + termKey + '):', cachedTargets.length, '명', cachedTargets);
        } finally {
            isScanning = false;
            scanApiCache = {};
        }
    }

    window.getDirectorBonusNoSalesPartners = function() {
        return cachedTargets.slice();
    };
    window.rescanDirectorBonusNoSales = function() {
        return runDirectorScanOnce(true);
    };

    function buildNoSalesMailSectionHtml(list) {
        if (!list || !list.length) return '';
        var rows = list.map(function(item) {
            return '<tr><td style="padding:6px 10px;border:1px solid #d1d5db;">' + item.name + '</td>' +
                '<td style="padding:6px 10px;border:1px solid #d1d5db;">' + item.id + '</td>' +
                '<td style="padding:6px 10px;border:1px solid #d1d5db;">' + item.rank + '</td>' +
                '<td style="padding:6px 10px;border:1px solid #d1d5db;text-align:right;font-weight:bold;color:#dc2626;">' + Math.round(item.bonus).toLocaleString() + '원</td></tr>';
        }).join('');
        return '<div style="margin-top:20px;padding:14px;border:1px solid #f59e0b;border-radius:8px;background:#fffbeb;">' +
            '<h3 style="margin:0 0 8px 0;color:#b45309;font-size:14px;">⚠️ 디렉터 이상 당기 수당 발생 / 당기 매출 없음 파트너 (' + list.length + '명)</h3>' +
            '<table style="width:100%;border-collapse:collapse;font-size:12px;background:#ffffff;">' +
            '<thead><tr style="background:#fef3c7;"><th style="padding:6px 10px;border:1px solid #d1d5db;">이름</th><th style="padding:6px 10px;border:1px solid #d1d5db;">회원번호</th><th style="padding:6px 10px;border:1px solid #d1d5db;">직급</th><th style="padding:6px 10px;border:1px solid #d1d5db;">당기 발생 수당</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>';
    }

    // fetch 캐시(스캔 중) + 메일 발송 자동 포함
    if (window.fetch && !window._bsDirectorMailFetchV74_19) {
        window._bsDirectorMailFetchV74_19 = true;
        var origFetch = window.fetch.bind(window);
        window.fetch = function(input, init) {
            var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();

            if (isScanning && method === 'GET') {
                var cacheKey = getCacheableScanUrlKey(url);
                if (cacheKey) {
                    if (scanApiCache[cacheKey]) {
                        return Promise.resolve(new Response(scanApiCache[cacheKey].text, {
                            status: scanApiCache[cacheKey].status,
                            headers: { 'Content-Type': 'application/json' }
                        }));
                    }
                    return origFetch(input, init).then(function(res) {
                        var cloned = res.clone();
                        cloned.text().then(function(txt) {
                            if (isScanning && res.ok) {
                                scanApiCache[cacheKey] = { status: res.status, text: txt };
                            }
                        }).catch(function() {});
                        return res;
                    });
                }
            }

            try {
                if (method === 'POST' && /mail|email|badge-report|report-mail|badge-send-now|badge-schedule/i.test(url)) {
                    var payload = {};
                    if (init && typeof init.body === 'string' && init.body.trim()) {
                        try { payload = JSON.parse(init.body); } catch (e) { payload = {}; }
                    }
                    var noSalesList = window.getDirectorBonusNoSalesPartners();
                    if (noSalesList.length > 0) {
                        payload.directorNoSalesPartners = noSalesList;
                        if (typeof payload.html === 'string' && payload.html.indexOf('당기 매출 없음 파트너') === -1) {
                            payload.html += buildNoSalesMailSectionHtml(noSalesList);
                        }
                        if (typeof payload.body === 'string' && payload.body.indexOf('당기 매출 없음 파트너') === -1) {
                            payload.body += buildNoSalesMailSectionHtml(noSalesList);
                        }
                        var headers = new Headers((init && init.headers) || (input && input.headers) || {});
                        if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
                        init = Object.assign({}, init || {}, {
                            headers: headers,
                            body: JSON.stringify(payload)
                        });
                        console.log('📧 [Cellvia Sim] 메일 요청에 당기매출없음 ' + noSalesList.length + '명 첨부 완료:', url);
                    }
                }
            } catch (e) {}
            return origFetch(input, init);
        };
    }

    document.addEventListener('change', function(e) {
        var el = e.target;
        if (el && (el.type === 'date' || el.tagName === 'SELECT')) {
            setTimeout(function() { runDirectorScanOnce(false); }, 400);
        }
    }, true);

    setTimeout(function() { runDirectorScanOnce(true); }, 500);
    console.log('[Cellvia Sim] Director+ No-Sales Summary Button + Mail Fix Loaded: Version-1.9');
})();
// ============================================================================
// [75] 📱 아이패드/태블릿 계보도 핀치 줌 보정 (중심점 고정 + 손가락 뗄 때 쏠림 방지) [Version-3]
// ============================================================================
(function initSmoothIpadPinchZoomV75_3() {
    if (window._bsSmoothIpadPinchV75_3) return;
    window._bsSmoothIpadPinchV75_3 = true;

    var MIN_SCALE = 0.2;
    var MAX_SCALE = 2.5;
    var SENSITIVITY = 0.85; // 1.0보다 낮을수록 더 부드럽게 반응
    var RELEASE_COOLDOWN_MS = 120; // 두 손가락 모두 뗀 직후 잔여 이동 차단 시간

    var pinching = false;
    var blockSingleTouchPan = false;
    var cooldownTimer = null;
    var startDist = 0;
    var startScale = 1;
    var startTx = 0;
    var startTy = 0;
    var startMidX = 0;
    var startMidY = 0;
    var prevTransition = '';

    function getCanvasTargets() {
        var container = document.getElementById('canvas-container')
            || document.getElementById('tree-container')
            || document.querySelector('.canvas-container, .tree-viewport, #viewport, main');
        var stage = document.getElementById('tree-canvas')
            || document.getElementById('org-tree')
            || document.getElementById('tree-wrapper')
            || document.querySelector('.tree-canvas, .org-tree, #canvas');
        return { container: container, stage: stage };
    }

    function readTransform(el) {
        var st = window.getComputedStyle(el).transform;
        if (!st || st === 'none') return { scale: 1, tx: 0, ty: 0 };
        var m = st.match(/matrix\(([^)]+)\)/);
        if (!m) return { scale: 1, tx: 0, ty: 0 };
        var vals = m[1].split(',').map(Number);
        return {
            scale: Math.hypot(vals[0], vals[1]) || 1,
            tx: vals[4] || 0,
            ty: vals[5] || 0
        };
    }

    function getTouchDist(t1, t2) {
        return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    }

    function getTouchMid(t1, t2, containerRect) {
        return {
            x: ((t1.clientX + t2.clientX) / 2) - containerRect.left,
            y: ((t1.clientY + t2.clientY) / 2) - containerRect.top
        };
    }

    function applyTransform(stage, scale, tx, ty) {
        stage.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + scale + ')';
        if (typeof window.currentScale === 'number') window.currentScale = scale;
        if (typeof window.scale === 'number') window.scale = scale;
        if (typeof window.zoomLevel === 'number') window.zoomLevel = scale;
        if (typeof window.panX === 'number') window.panX = tx;
        if (typeof window.panY === 'number') window.panY = ty;
        if (typeof window.translateX === 'number') window.translateX = tx;
        if (typeof window.translateY === 'number') window.translateY = ty;
    }

    function bindPinch() {
        var t = getCanvasTargets();
        if (!t.container || !t.stage) return false;

        t.container.style.touchAction = 'none';

        ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(evtName) {
            t.container.addEventListener(evtName, function(e) {
                e.preventDefault();
            }, { passive: false, capture: true });
        });

        t.container.addEventListener('touchstart', function(e) {
            if (e.touches && e.touches.length === 2) {
                if (cooldownTimer) {
                    clearTimeout(cooldownTimer);
                    cooldownTimer = null;
                }
                e.preventDefault();
                e.stopImmediatePropagation();
                pinching = true;
                blockSingleTouchPan = true;
                startDist = getTouchDist(e.touches[0], e.touches[1]);

                var rect = t.container.getBoundingClientRect();
                var mid = getTouchMid(e.touches[0], e.touches[1], rect);
                startMidX = mid.x;
                startMidY = mid.y;

                var cur = readTransform(t.stage);
                startScale = cur.scale;
                startTx = cur.tx;
                startTy = cur.ty;

                prevTransition = t.stage.style.transition;
                t.stage.style.transition = 'none';
            } else if (blockSingleTouchPan) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }, { passive: false, capture: true });

        t.container.addEventListener('touchmove', function(e) {
            // 핀치 종료 직후 남아 있는 1손가락 움직임 차단 (쏠림 방지)
            if (blockSingleTouchPan && !pinching) {
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }
            if (!pinching || !e.touches || e.touches.length !== 2) return;

            e.preventDefault();
            e.stopImmediatePropagation();

            var currDist = getTouchDist(e.touches[0], e.touches[1]);
            if (startDist <= 0) return;

            var rawRatio = currDist / startDist;
            var dampedRatio = 1 + (rawRatio - 1) * SENSITIVITY;
            var nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, startScale * dampedRatio));
            var actualRatio = nextScale / startScale;

            var rect = t.container.getBoundingClientRect();
            var currMid = getTouchMid(e.touches[0], e.touches[1], rect);
            var nextTx = currMid.x - (startMidX - startTx) * actualRatio;
            var nextTy = currMid.y - (startMidY - startTy) * actualRatio;

            applyTransform(t.stage, nextScale, nextTx, nextTy);
        }, { passive: false, capture: true });

        // Pointer 이벤트 기반 패닝이 남아 있는 경우 함께 차단
        t.container.addEventListener('pointermove', function(e) {
            if (pinching || blockSingleTouchPan) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }, { passive: false, capture: true });

        function endPinch(e) {
            var remaining = e.touches ? e.touches.length : 0;

            if (pinching && remaining < 2) {
                pinching = false;
                t.stage.style.transition = prevTransition || '';
                e.preventDefault();
                e.stopImmediatePropagation();
            } else if (blockSingleTouchPan) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }

            // 두 손가락이 모두 화면에서 떨어진 뒤 짧은 쿨다운 후 일반 드래그 허용
            if (blockSingleTouchPan && remaining === 0) {
                if (cooldownTimer) clearTimeout(cooldownTimer);
                cooldownTimer = setTimeout(function() {
                    blockSingleTouchPan = false;
                    cooldownTimer = null;
                }, RELEASE_COOLDOWN_MS);
            }
        }

        t.container.addEventListener('touchend', endPinch, { passive: false, capture: true });
        t.container.addEventListener('touchcancel', endPinch, { passive: false, capture: true });
        console.log('[Cellvia Sim] Smooth iPad Pinch Zoom (No Release Drift) Loaded: Version-75.3');
        return true;
    }

    if (!bindPinch()) {
        window.addEventListener('load', bindPinch);
        setTimeout(bindPinch, 1000);
    }
})();
// ============================================================================
// [76] 📱 아이패드/태블릿 플로팅 창(매출기간검색·내비게이터 등) 헤더 터치 드래그 지원
// ============================================================================
(function initIpadModalTouchDragV76() {
    if (window._bsIpadModalTouchDragV76) return;
    window._bsIpadModalTouchDragV76 = true;

    var activeHeader = null;
    var activeTouchId = null;

    function isInteractiveEl(el) {
        return !!(el && el.closest && el.closest('button, input, select, textarea, a, label, [role="button"], .close-btn'));
    }

    function findDraggableHeader(target) {
        var el = target;
        for (var i = 0; i < 4 && el && el !== document.body; i++) {
            var style = window.getComputedStyle(el);
            var isMoveCursor = style.cursor === 'move' || style.cursor === 'grab' || style.cursor === 'grabbing';
            var isHeaderEl = (el.id && /header|head|title|drag|nav/i.test(el.id))
                || (typeof el.className === 'string' && /header|head|title|drag|handle/i.test(el.className));

            if (isMoveCursor || isHeaderEl) {
                var win = el.closest('[style*="position: fixed"], [style*="position:fixed"], [style*="position: absolute"], [style*="position:absolute"]') || el.parentElement;
                if (win && win !== document.body) {
                    var winPos = window.getComputedStyle(win).position;
                    if (winPos === 'fixed' || winPos === 'absolute') {
                        return el;
                    }
                }
            }
            el = el.parentElement;
        }
        return null;
    }

    function fireMouseEvent(type, target, touch) {
        var evt = new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: touch.clientX,
            clientY: touch.clientY,
            screenX: touch.screenX,
            screenY: touch.screenY,
            button: 0,
            buttons: type === 'mouseup' ? 0 : 1
        });
        target.dispatchEvent(evt);
    }

    document.addEventListener('touchstart', function(e) {
        if (!e.touches || e.touches.length !== 1) return;
        if (isInteractiveEl(e.target)) return;

        var header = findDraggableHeader(e.target);
        if (!header) return;

        activeHeader = header;
        activeTouchId = e.touches[0].identifier;
        header.style.touchAction = 'none';

        fireMouseEvent('mousedown', header, e.touches[0]);
    }, { passive: true, capture: true });

    document.addEventListener('touchmove', function(e) {
        if (!activeHeader || !e.touches || e.touches.length !== 1) return;
        var touch = null;
        for (var i = 0; i < e.touches.length; i++) {
            if (e.touches[i].identifier === activeTouchId) {
                touch = e.touches[i];
                break;
            }
        }
        if (!touch) return;

        e.preventDefault();
        fireMouseEvent('mousemove', document, touch);
    }, { passive: false, capture: true });

    function endTouchDrag(e) {
        if (!activeHeader) return;
        var touch = (e.changedTouches && e.changedTouches[0]) || null;
        if (touch) {
            fireMouseEvent('mouseup', document, touch);
        }
        activeHeader = null;
        activeTouchId = null;
    }

    document.addEventListener('touchend', endTouchDrag, { passive: true, capture: true });
    document.addEventListener('touchcancel', endTouchDrag, { passive: true, capture: true });

    console.log('[Cellvia Sim] iPad Modal/Navigator Touch Drag Loaded: Version-76');
})();