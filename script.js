/* ============================================================
   SCRIPT.JS
   PT Yih Quan Footwear Indonesia
   Rekap Target Harian Produksi Converse
   STITCHING : Repro dan WIP
   ASSEMBLY  : Tanpa Repro dan WIP
   PERSENTASE: SCAN PPC / TARGET x 100%
   ============================================================ */

'use strict';

/* 1. KONFIGURASI */
const APP_PASS_DEFAULT = 'yq2025';
const STD_HOURS = 8;
const TOTAL_LINE = 7;

const DEPTS = [
    { key: 'stitching', label: 'STITCHING' },
    { key: 'assembly', label: 'ASSEMBLY' }
];

const HARI = [
    'Minggu', 'Senin', 'Selasa', 'Rabu',
    'Kamis', 'Jumat', 'Sabtu'
];

const BULAN = [
    'Januari', 'Februari', 'Maret', 'April',
    'Mei', 'Juni', 'Juli', 'Agustus',
    'September', 'Oktober', 'November', 'Desember'
];

/* 2. HELPER */
const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);

function todayStr() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
    ].join('-');
}

function fmt(value) {
    return Number(value || 0).toLocaleString('id-ID');
}

function f1(value) {
    return Number(value || 0).toFixed(1);
}

function enc(object) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(object))));
}

function dec(value) {
    return JSON.parse(decodeURIComponent(escape(atob(value))));
}

function esc(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function longDate(dateString) {
    const date = new Date(dateString + 'T00:00:00');

    if (Number.isNaN(date.getTime())) return '-';

    return `${HARI[date.getDay()]}, ${date.getDate()} ${BULAN[date.getMonth()]} ${date.getFullYear()}`;
}

function safeNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) && number >= 0
        ? number
        : 0;
}

function validDateString(value) {
    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const date = new Date(value + 'T00:00:00');

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

/* 3. STATE DAN PENYIMPANAN */
let state = {};

try {
    state = JSON.parse(localStorage.getItem('yqRecap') || '{}') || {};
} catch (error) {
    state = {};
}

function saveState() {
    try {
        localStorage.setItem('yqRecap', JSON.stringify(state));
    } catch (error) {
        alert('Data gagal disimpan. Penyimpanan browser mungkin penuh.');
    }
}

let currentDate = todayStr();
let currentTab = 'home';
let isAdmin = sessionStorage.getItem('yqAdmin') === '1';
let shared = null;

/* 4. FORMAT DATA LINE */
function defLines(tph = 160) {
    return Array.from({ length: TOTAL_LINE }, () => ({
        tph,
        ot: null,
        out: 0,
        scan: 0,
        repro: 0,
        wip: 0,
        remark: ''
    }));
}

function norm(line) {
    line = line || {};

    let overtime = null;

    if (
        line.ot !== null &&
        line.ot !== undefined &&
        line.ot !== ''
    ) {
        const number = Number(line.ot);

        overtime = Number.isFinite(number) && number >= 0
            ? number
            : null;
    }

    return {
        tph: safeNumber(line.tph),
        ot: overtime,
        out: safeNumber(line.out),
        scan: safeNumber(line.scan),

        // Data lama tetap dibaca agar kompatibel.
        // Assembly tidak menampilkan atau menghitung Repro dan WIP.
        repro: safeNumber(line.repro),
        wip: safeNumber(line.wip),

        remark: String(line.remark || '')
    };
}

/* 5. MODE LINK KARYAWAN */
function checkHash() {
    const match = location.hash.match(/#v=([A-Za-z0-9+/=]+)/);

    if (!match) return false;

    try {
        const object = dec(match[1]);

        if (
            !object ||
            !validDateString(object.d) ||
            !Array.isArray(object.s) ||
            !Array.isArray(object.a)
        ) {
            return false;
        }

        shared = {
            date: object.d,
            stitching: object.s.slice(0, TOTAL_LINE).map(norm),
            assembly: object.a.slice(0, TOTAL_LINE).map(norm)
        };

        isAdmin = false;
        sessionStorage.removeItem('yqAdmin');

        return true;

    } catch (error) {
        shared = null;
        return false;
    }
}

/* 6. MENGAMBIL DATA TANGGAL */
function getDay(dateString) {
    if (shared && dateString === shared.date) {
        return {
            stitching: shared.stitching,
            assembly: shared.assembly
        };
    }

    if (!state[dateString]) {
        state[dateString] = {};
    }

    const day = state[dateString];

    DEPTS.forEach(dept => {
        if (!Array.isArray(day[dept.key])) {
            day[dept.key] = defLines(160);
        }

        day[dept.key] = Array.from(
            { length: TOTAL_LINE },
            (_, index) => norm(day[dept.key][index])
        );
    });

    return day;
}

/* 7. PERHITUNGAN TARGET DAN LEMBUR */
function autoOT(dateString) {
    const day = new Date(dateString + 'T00:00:00').getDay();

    // Senin dan Selasa = 3 jam lembur.
    // Rabu sampai Minggu = 2 jam lembur.
    return (day === 1 || day === 2) ? 3 : 2;
}

function hoursOf(line, dateString) {
    const overtime = line.ot === null
        ? autoOT(dateString)
        : line.ot;

    return STD_HOURS + overtime;
}

function targetOf(line, dateString) {
    return Math.round(
        safeNumber(line.tph) * hoursOf(line, dateString)
    );
}

/* PERSENTASE SCAN PPC = SCAN PPC / TARGET x 100% */
function pctOf(scan, target) {
    return target > 0
        ? (scan / target) * 100
        : 0;
}

function clsOf(percent) {
    if (percent >= 100) return 'ok';
    if (percent >= 90) return 'warn';

    return 'bad';
}

function badgeHTML(percent) {
    const statusClass = clsOf(percent);

    let label = 'SHORT';

    if (percent >= 100) {
        label = 'ACHIEVE';
    } else if (percent >= 90) {
        label = 'HAMPIR';
    }

    return `<span class="badge ${statusClass}">${label}</span>`;
}

/* 8. TOTAL DEPARTEMEN */
function sums(dept) {
    const day = getDay(currentDate);

    const total = {
        t: 0,
        o: 0,
        s: 0,
        r: 0,
        w: 0
    };

    day[dept].forEach(line => {
        total.t += targetOf(line, currentDate);
        total.o += line.out;
        total.s += line.scan;

        // Repro dan WIP hanya dihitung untuk Stitching.
        if (dept === 'stitching') {
            total.r += line.repro;
            total.w += line.wip;
        }
    });

    return total;
}

/* 9. MEMBUAT BARIS TABEL */
function rowHTML(dept, index, line) {
    const disabled = isAdmin && !shared ? '' : 'disabled';

    const target = targetOf(line, currentDate);

    // Persentase menggunakan Scan PPC, bukan Output.
    const percent = pctOf(line.scan, target);

    // Kekurangan target dihitung dari Scan PPC.
    const gap = Math.max(0, target - line.scan);

    const hours = hoursOf(line, currentDate);

    const missingPercent = target > 0
        ? (gap / target) * 100
        : 0;

    const isStitching = dept === 'stitching';

    return `
        <tr>
            <td class="line-td">LINE ${index + 1}</td>

            <td>
                <input type="number" min="0" ${disabled}
                    data-dept="${dept}" data-idx="${index}"
                    data-f="tph" value="${line.tph}">
            </td>

            <td>
                <input type="number" min="0" step="0.5"
                    placeholder="${autoOT(currentDate)} (auto)" ${disabled}
                    data-dept="${dept}" data-idx="${index}"
                    data-f="ot" value="${line.ot === null ? '' : line.ot}">
            </td>

            <td id="c-${dept}-${index}-hours">${hours} jam</td>

            <td class="target-td" id="c-${dept}-${index}-target">
                ${fmt(target)}
            </td>

            <td>
                <input type="number" min="0" ${disabled}
                    data-dept="${dept}" data-idx="${index}"
                    data-f="out" value="${line.out}">
            </td>

            <td>
                <input type="number" min="0" ${disabled}
                    data-dept="${dept}" data-idx="${index}"
                    data-f="scan" value="${line.scan}">
            </td>

            ${isStitching ? `
                <td>
                    <input type="number" min="0" ${disabled}
                        data-dept="${dept}" data-idx="${index}"
                        data-f="repro" value="${line.repro}">
                </td>

                <td>
                    <input type="number" min="0" ${disabled}
                        data-dept="${dept}" data-idx="${index}"
                        data-f="wip" value="${line.wip}">
                </td>
            ` : ''}

            <td class="pct ${clsOf(percent)}"
                id="c-${dept}-${index}-pct">

                ${target > 0 ? f1(percent) + '%' : '—'}

            </td>

            <td class="gap ${gap > 0 ? 'bad' : 'ok'}"
                id="c-${dept}-${index}-gap">

                ${gap > 0 ? '-' + fmt(gap) : '0'}

            </td>

            <td class="status-td"
                id="c-${dept}-${index}-status">

                ${badgeHTML(percent)}

                ${gap > 0
                    ? `<div class="hint">Kurang ${f1(missingPercent)}% (${fmt(gap)} pcs)</div>`
                    : `<div class="hint ok-hint">Sesuai target</div>`}

            </td>

            <td>
                <input type="text" class="remark"
                    placeholder="${gap > 0 ? 'Alasan kurang target...' : 'Sesuai target'}"
                    ${disabled}
                    data-dept="${dept}" data-idx="${index}"
                    data-f="remark" value="${esc(line.remark)}">
            </td>
        </tr>
    `;
}

/* 10. RENDER TABEL DEPARTEMEN */
function renderDept(dept) {
    const day = getDay(currentDate);

    $('#tb-' + dept).innerHTML = day[dept]
        .map((line, index) => rowHTML(dept, index, line))
        .join('');

    recalcTotals(dept);
}

/* 11. UPDATE BARIS SETELAH INPUT */
function updateRow(dept, index) {
    const line = getDay(currentDate)[dept][index];

    const target = targetOf(line, currentDate);

    // Persentase menggunakan Scan PPC.
    const percent = pctOf(line.scan, target);

    // Kekurangan target menggunakan Scan PPC.
    const gap = Math.max(0, target - line.scan);

    const hours = hoursOf(line, currentDate);

    $('#c-' + dept + '-' + index + '-target').textContent =
        fmt(target);

    $('#c-' + dept + '-' + index + '-hours').textContent =
        hours + ' jam';

    const percentCell = $('#c-' + dept + '-' + index + '-pct');

    percentCell.textContent = target > 0
        ? f1(percent) + '%'
        : '—';

    percentCell.className = 'pct ' + clsOf(percent);

    const gapCell = $('#c-' + dept + '-' + index + '-gap');

    gapCell.textContent = gap > 0
        ? '-' + fmt(gap)
        : '0';

    gapCell.className = 'gap ' + (gap > 0 ? 'bad' : 'ok');

    const statusCell = $('#c-' + dept + '-' + index + '-status');

    statusCell.innerHTML = badgeHTML(percent) + (
        gap > 0
            ? `<div class="hint">Kurang ${f1((gap / target) * 100)}% (${fmt(gap)} pcs)</div>`
            : `<div class="hint ok-hint">Sesuai target</div>`
    );

    recalcTotals(dept);
}

/* 12. HITUNG TOTAL TABEL */
function recalcTotals(dept) {
    const total = sums(dept);

    // Total persentase menggunakan total Scan PPC / total Target.
    const percent = pctOf(total.s, total.t);

    $('#tot-' + dept + '-target').textContent = fmt(total.t);
    $('#tot-' + dept + '-out').textContent = fmt(total.o);
    $('#tot-' + dept + '-scan').textContent = fmt(total.s);

    // Elemen Repro dan WIP hanya tersedia di Stitching.
    if (dept === 'stitching') {
        $('#tot-stitching-repro').textContent = fmt(total.r);
        $('#tot-stitching-wip').textContent = fmt(total.w);
    }

    const percentCell = $('#tot-' + dept + '-pct');

    percentCell.textContent = f1(percent) + '%';
    percentCell.className = 'pct ' + clsOf(percent);

    // Kekurangan total dihitung dari Scan PPC.
    const gap = Math.max(0, total.t - total.s);

    $('#tot-' + dept + '-gap').textContent =
        gap > 0 ? '-' + fmt(gap) : '0';
}

/* 13. MENANGANI INPUT */
function onDeptInput(event) {
    const element = event.target;

    if (!element.dataset.f || !isAdmin || shared) return;

    const dept = element.dataset.dept;
    const index = Number(element.dataset.idx);
    const field = element.dataset.f;

    const allowedFields = dept === 'stitching'
        ? ['tph', 'ot', 'out', 'scan', 'repro', 'wip', 'remark']
        : ['tph', 'ot', 'out', 'scan', 'remark'];

    if (
        !DEPTS.some(item => item.key === dept) ||
        !allowedFields.includes(field) ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= TOTAL_LINE
    ) {
        return;
    }

    const line = getDay(currentDate)[dept][index];

    if (field === 'remark') {
        line.remark = element.value;

    } else if (field === 'ot') {
        const value = element.value.trim();

        if (value === '') {
            line.ot = null;
        } else {
            const number = Number(value);

            line.ot = Number.isFinite(number) && number >= 0
                ? number
                : 0;
        }

    } else {
        line[field] = safeNumber(element.value);
    }

    saveState();

    updateRow(dept, index);

    if (currentTab === 'home') renderHome();
    if (currentTab === 'report') renderReport();
}

/* 14. DASHBOARD HOME */
function renderHome() {
    const stitching = sums('stitching');
    const assembly = sums('assembly');

    // Dashboard menggunakan Scan PPC / Target.
    const stitchingPercent = pctOf(stitching.s, stitching.t);
    const assemblyPercent = pctOf(assembly.s, assembly.t);

    $('#h-st-t').textContent = fmt(stitching.t);
    $('#h-st-o').textContent = fmt(stitching.o);

    const stPercent = $('#h-st-p');

    stPercent.textContent = f1(stitchingPercent) + '%';
    stPercent.className = 'big ' + clsOf(stitchingPercent);

    $('#h-as-t').textContent = fmt(assembly.t);
    $('#h-as-o').textContent = fmt(assembly.o);

    const asPercent = $('#h-as-p');

    asPercent.textContent = f1(assemblyPercent) + '%';
    asPercent.className = 'big ' + clsOf(assemblyPercent);

    const overtime = autoOT(currentDate);

    $('#h-sched').textContent =
        `${STD_HOURS} jam kerja + lembur ${overtime} jam (total ${STD_HOURS + overtime} jam)`;

    $('#h-date2').textContent = longDate(currentDate);
}

/* 15. MEMBUAT LAPORAN STITCHING */
function renderStitchingReport() {
    const day = getDay(currentDate);
    const total = sums('stitching');

    // Persentase laporan menggunakan Scan PPC.
    const totalPercent = pctOf(total.s, total.t);

    let html = '';

    day.stitching.forEach((line, index) => {
        const target = targetOf(line, currentDate);
        const linePercent = pctOf(line.scan, target);

        html += `
            <tr>
                <td class="line-td">LINE ${index + 1}</td>
                <td>${fmt(target)}</td>
                <td>${fmt(line.out)}</td>
                <td>${fmt(line.scan)}</td>
                <td>${fmt(line.repro)}</td>
                <td>${fmt(line.wip)}</td>

                <td class="pct ${clsOf(linePercent)}">
                    ${target > 0 ? f1(linePercent) + '%' : '—'}
                </td>

                <td>${badgeHTML(linePercent)}</td>

                <td>${esc(line.remark) || '-'}</td>
            </tr>
        `;
    });

    html += `
        <tr class="totrow">
            <td>TOTAL</td>
            <td>${fmt(total.t)}</td>
            <td>${fmt(total.o)}</td>
            <td>${fmt(total.s)}</td>
            <td>${fmt(total.r)}</td>
            <td>${fmt(total.w)}</td>

            <td class="pct ${clsOf(totalPercent)}">
                ${f1(totalPercent)}%
            </td>

            <td>${badgeHTML(totalPercent)}</td>
            <td>-</td>
        </tr>
    `;

    $('#rb-stitching').innerHTML = html;
}

/* 16. MEMBUAT LAPORAN ASSEMBLY */
function renderAssemblyReport() {
    const day = getDay(currentDate);
    const total = sums('assembly');

    // Persentase laporan menggunakan Scan PPC.
    const totalPercent = pctOf(total.s, total.t);

    let html = '';

    day.assembly.forEach((line, index) => {
        const target = targetOf(line, currentDate);
        const linePercent = pctOf(line.scan, target);

        html += `
            <tr>
                <td class="line-td">LINE ${index + 1}</td>
                <td>${fmt(target)}</td>
                <td>${fmt(line.out)}</td>
                <td>${fmt(line.scan)}</td>

                <td class="pct ${clsOf(linePercent)}">
                    ${target > 0 ? f1(linePercent) + '%' : '—'}
                </td>

                <td>${badgeHTML(linePercent)}</td>

                <td>${esc(line.remark) || '-'}</td>
            </tr>
        `;
    });

    html += `
        <tr class="totrow">
            <td>TOTAL</td>
            <td>${fmt(total.t)}</td>
            <td>${fmt(total.o)}</td>
            <td>${fmt(total.s)}</td>

            <td class="pct ${clsOf(totalPercent)}">
                ${f1(totalPercent)}%
            </td>

            <td>${badgeHTML(totalPercent)}</td>
            <td>-</td>
        </tr>
    `;

    $('#rb-assembly').innerHTML = html;
}

/* 17. LAPORAN AKHIRAN */
function renderReport() {
    const stitching = sums('stitching');
    const assembly = sums('assembly');

    const grandTarget = stitching.t + assembly.t;
    const grandOutput = stitching.o + assembly.o;
    const grandScan = stitching.s + assembly.s;

    // Persentase gabungan menggunakan total Scan PPC / total Target.
    const grandPercent = pctOf(grandScan, grandTarget);

    $('#r-t').textContent = fmt(grandTarget);
    $('#r-o').textContent = fmt(grandOutput);

    const reportPercent = $('#r-p');

    reportPercent.textContent = f1(grandPercent) + '%';
    reportPercent.className = 'big ' + clsOf(grandPercent);

    // Total Scan PPC dari kedua departemen.
    $('#r-s').textContent = fmt(grandScan);

    // Repro dan WIP hanya dari Stitching.
    $('#r-r').textContent = fmt(stitching.r);
    $('#r-w').textContent = fmt(stitching.w);

    $('#r-date').textContent =
        'Per tanggal: ' + longDate(currentDate);

    renderStitchingReport();
    renderAssemblyReport();
}

/* 18. NAVIGASI TAB */
function setTab(tab) {
    const allowedTabs = [
        'home',
        'stitching',
        'assembly',
        'report'
    ];

    if (!allowedTabs.includes(tab)) return;

    currentTab = tab;

    $$('.navbtn').forEach(button => {
        button.classList.toggle(
            'active',
            button.dataset.tab === tab
        );
    });

    $$('.tab').forEach(section => {
        section.classList.toggle(
            'show',
            section.id === 'tab-' + tab
        );
    });

    if (tab === 'home') renderHome();
    if (tab === 'report') renderReport();
}

/* 19. TAMPILAN MODE ADMIN / KARYAWAN */
function applyModeUI() {
    const adminMode = isAdmin && !shared;

    $('#toolbar').classList.toggle('show', adminMode);

    $('#btnLogin').style.display =
        adminMode || shared ? 'none' : '';

    const banner = $('#viewerBanner');

    banner.classList.toggle('show', !!shared);

    if (shared) {
        banner.innerHTML =
            'Mode Karyawan (hanya lihat) — Anda melihat snapshot rekap dari Admin untuk tanggal <b>' +
            longDate(shared.date) + '</b>.';
    } else {
        banner.innerHTML = '';
    }

    $('#datePick').disabled = !!shared;
    $('#datePick').style.display = shared ? 'none' : '';
}

/* 20. RENDER SELURUH APLIKASI */
function renderAll() {
    applyModeUI();

    $('#datePick').value = currentDate;

    $('#st-date').textContent = longDate(currentDate);
    $('#as-date').textContent = longDate(currentDate);

    renderHome();

    renderDept('stitching');
    renderDept('assembly');

    renderReport();
}

/* 21. JAM DIGITAL */
function tick() {
    const now = new Date();

    const pad = value =>
        String(value).padStart(2, '0');

    const clock = $('#clockNow');
    const date = $('#dateNow');

    if (clock) {
        clock.textContent =
            `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} WIB`;
    }

    if (date) {
        date.textContent =
            `${HARI[now.getDay()]}, ${now.getDate()} ${BULAN[now.getMonth()]} ${now.getFullYear()}`;
    }
}

/* 22. LOGIN DAN PASSWORD */
function getPass() {
    return localStorage.getItem('yqPass') || APP_PASS_DEFAULT;
}

function loginAdmin(event) {
    event.preventDefault();

    if (shared) {
        alert('Link karyawan hanya dapat digunakan untuk melihat data.');
        return;
    }

    if ($('#passInput').value === getPass()) {
        isAdmin = true;

        sessionStorage.setItem('yqAdmin', '1');

        $('#loginOverlay').classList.remove('show');

        renderAll();

        alert('Login berhasil. Mode Admin aktif.');

    } else {
        alert('Password salah!');
        $('#passInput').select();
    }
}

function logoutAdmin() {
    isAdmin = false;

    sessionStorage.removeItem('yqAdmin');

    renderAll();

    alert('Anda sudah logout dari mode admin.');
}

function changePassword() {
    const oldPassword = prompt('Masukkan password lama:');

    if (oldPassword === null) return;

    if (oldPassword !== getPass()) {
        alert('Password lama salah!');
        return;
    }

    const newPassword = prompt('Password baru (minimal 4 karakter):');

    if (newPassword === null) return;

    if (newPassword.length < 4) {
        alert('Password terlalu pendek.');
        return;
    }

    localStorage.setItem('yqPass', newPassword);

    alert('Password berhasil diganti.');
}

/* 23. LINK KARYAWAN */
async function createShareLink() {
    if (!isAdmin || shared) return;

    const day = getDay(currentDate);

    const snapshot = {
        d: currentDate,
        s: day.stitching,
        a: day.assembly
    };

    const url =
        location.href.split('#')[0] + '#v=' + enc(snapshot);

    try {
        if (!navigator.clipboard) {
            throw new Error('Clipboard tidak tersedia');
        }

        await navigator.clipboard.writeText(url);

        alert(
            'Link karyawan berhasil disalin. Silakan kirim ke grup karyawan.'
        );

    } catch (error) {
        prompt('Salin link berikut untuk karyawan:', url);
    }
}

/* 24. EXPORT DATA */
function exportData() {
    if (!isAdmin || shared) return;

    const blob = new Blob(
        [JSON.stringify(state, null, 2)],
        { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;
    link.download = 'rekap-yihquan-' + currentDate + '.json';

    document.body.appendChild(link);

    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

/* 25. VALIDASI DATA IMPORT */
function validateImportData(data) {
    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        throw new Error('Format data tidak valid.');
    }

    const result = {};

    Object.keys(data).forEach(date => {
        if (!validDateString(date)) {
            throw new Error('Tanggal data tidak valid: ' + date);
        }

        const day = data[date];

        if (
            !day ||
            typeof day !== 'object' ||
            Array.isArray(day)
        ) {
            throw new Error('Struktur tanggal tidak valid.');
        }

        result[date] = {};

        DEPTS.forEach(dept => {
            if (!Array.isArray(day[dept.key])) {
                throw new Error(
                    'Data ' + dept.label + ' tidak valid.'
                );
            }

            if (day[dept.key].length > TOTAL_LINE) {
                throw new Error(
                    'Jumlah line ' + dept.label + ' melebihi 7.'
                );
            }

            result[date][dept.key] = Array.from(
                { length: TOTAL_LINE },
                (_, index) => norm(day[dept.key][index])
            );
        });
    });

    return result;
}

/* 26. IMPORT DATA */
function importData(event) {
    if (!isAdmin || shared) return;

    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const imported = JSON.parse(reader.result);
            const validated = validateImportData(imported);

            if (
                !confirm(
                    'Import akan mengganti seluruh data yang tersimpan. Lanjutkan?'
                )
            ) {
                return;
            }

            state = validated;

            saveState();
            renderAll();

            alert('Data berhasil di-import.');

        } catch (error) {
            alert('Import gagal!\n\n' + error.message);

        } finally {
            $('#fileImport').value = '';
        }
    };

    reader.onerror = () => {
        alert('File tidak dapat dibaca.');
        $('#fileImport').value = '';
    };

    reader.readAsText(file);
}

/* 27. RESET DATA HARIAN */
function resetDay() {
    if (!isAdmin || shared) return;

    const confirmation = confirm(
        'Reset semua data tanggal ' + currentDate +
        '?\n\nData tanggal ini akan dihapus.'
    );

    if (!confirmation) return;

    delete state[currentDate];

    saveState();
    renderAll();

    alert('Data tanggal berhasil di-reset.');
}

/* 28. CETAK LAPORAN */
function printReport() {
    setTab('report');

    window.setTimeout(() => {
        window.print();
    }, 350);
}

/* 29. EVENT LISTENER */
function bindEvents() {
    $$('.navbtn').forEach(button => {
        button.addEventListener('click', () => {
            setTab(button.dataset.tab);
        });
    });

    ['stitching', 'assembly'].forEach(dept => {
        $('#tb-' + dept).addEventListener(
            'input',
            onDeptInput
        );
    });

    $('#datePick').addEventListener('change', event => {
        if (shared) return;

        currentDate = validDateString(event.target.value)
            ? event.target.value
            : todayStr();

        renderAll();
    });

    $('#btnLogin').addEventListener('click', () => {
        if (shared) return;

        $('#loginOverlay').classList.add('show');

        $('#passInput').value = '';
        $('#passInput').focus();
    });

    $('#btnCancel').addEventListener('click', () => {
        $('#loginOverlay').classList.remove('show');
    });

    $('#loginForm').addEventListener(
        'submit',
        loginAdmin
    );

    $('#btnLogout').addEventListener(
        'click',
        logoutAdmin
    );

    $('#btnPass').addEventListener(
        'click',
        changePassword
    );

    $('#btnShare').addEventListener(
        'click',
        createShareLink
    );

    $('#btnPrint').addEventListener(
        'click',
        printReport
    );

    $('#btnExport').addEventListener(
        'click',
        exportData
    );

    $('#btnImport').addEventListener('click', () => {
        if (isAdmin && !shared) {
            $('#fileImport').click();
        }
    });

    $('#fileImport').addEventListener(
        'change',
        importData
    );

    $('#btnResetDay').addEventListener(
        'click',
        resetDay
    );

    $('#loginOverlay').addEventListener('click', event => {
        if (event.target === $('#loginOverlay')) {
            $('#loginOverlay').classList.remove('show');
        }
    });
}

/* 30. INISIALISASI */
function initApp() {
    const hasShared = checkHash();

    currentDate = hasShared
        ? shared.date
        : todayStr();

    bindEvents();

    $('#datePick').value = currentDate;

    tick();

    renderAll();

    setTab('home');

    window.setInterval(tick, 1000);
}

initApp();