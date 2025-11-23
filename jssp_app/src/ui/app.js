
// ===================================
// Global State
// ===================================
let currentProblem = null;
let currentSolution = null;

// ===================================
// DOM Elements
// ===================================
const elements = {
    navItems: document.querySelectorAll('.nav-item'),
    viewSections: document.querySelectorAll('.view-section'),
    pageTitle: document.getElementById('pageTitle'),

    dashJobs: document.getElementById('dashJobs'),
    dashMachines: document.getElementById('dashMachines'),
    dashMakespan: document.getElementById('dashMakespan'),
    activityList: document.getElementById('activityList'),

    tabPills: document.querySelectorAll('.pill'),
    subTabs: document.querySelectorAll('.sub-tab'),

    uploadArea: document.getElementById('uploadArea'),
    fileInput: document.getElementById('fileInput'),
    fileInfo: document.getElementById('fileInfo'),
    fileName: document.getElementById('fileName'),
    clearFileBtn: document.getElementById('clearFile'),

    numJobs: document.getElementById('numJobs'),
    numMachines: document.getElementById('numMachines'),
    minDuration: document.getElementById('minDuration'),
    maxDuration: document.getElementById('maxDuration'),
    generateBtn: document.getElementById('generateBtn'),

    manualInput: document.getElementById('manualInput'),
    loadManualBtn: document.getElementById('loadManualBtn'),

    solveBtn: document.getElementById('solveBtn'),
    resetBtn: document.getElementById('resetBtn'),

    ganttChart: document.getElementById('ganttChart'),
    scheduleTableBody: document.getElementById('scheduleTableBody')
};

// ===================================
// Navigation & UML
// ===================================
elements.navItems.forEach(item => {
    item.addEventListener('click', () => {
        const target = item.dataset.target;
        elements.navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
        elements.viewSections.forEach(view => view.classList.remove('active'));
        document.getElementById(`view-${target}`).classList.add('active');

        const titleMap = {
            'dashboard': 'Dashboard',
            'input': 'Input Data',
            'schedule': 'Schedule & Results',
            'uml': 'Διαγράμματα UML'
        };
        elements.pageTitle.textContent = titleMap[target];

        if (target === 'uml') renderUML();
    });
});

async function renderUML() {
    const element = document.getElementById('umlDiagram');
    if (element.getAttribute('data-rendered') === 'true') return;

    element.innerHTML = '<div class="loading-spinner">Loading UML...</div>';

    try {
        let umlContent;
        if (window.electronAPI) {
            umlContent = await window.electronAPI.getUml();
        } else {
            const response = await fetch(`/api/uml?t=${Date.now()}`);
            if (!response.ok) throw new Error('Failed to fetch UML');
            umlContent = await response.text();
        }

        console.log("UML Data:", umlContent); // Debugging
        element.innerHTML = umlContent;
        element.removeAttribute('data-processed');

        if (window.mermaid) {
            await mermaid.run({ nodes: [element] });
            element.setAttribute('data-rendered', 'true');
        } else {
            throw new Error('Mermaid library not loaded');
        }
    } catch (error) {
        console.error(error);
        element.innerHTML = `<div class="error">Error loading UML: ${error.message}</div>`;
        showToast('Failed to load UML', 'error');
    }
}

// ===================================
// Tab & Input Logic
// ===================================
elements.tabPills.forEach(pill => {
    pill.addEventListener('click', () => {
        const tab = pill.dataset.tab;
        elements.tabPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        elements.subTabs.forEach(t => t.classList.remove('active'));
        document.getElementById(`tab-${tab}`).classList.add('active');
    });
});

elements.uploadArea.addEventListener('click', () => elements.fileInput.click());
elements.uploadArea.addEventListener('dragover', (e) => { e.preventDefault(); elements.uploadArea.style.borderColor = 'var(--accent-primary)'; });
elements.uploadArea.addEventListener('dragleave', () => { elements.uploadArea.style.borderColor = 'var(--border-color)'; });
elements.uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    elements.uploadArea.style.borderColor = 'var(--border-color)';
    if (e.dataTransfer.files.length > 0) handleFileUpload(e.dataTransfer.files[0]);
});
elements.fileInput.addEventListener('change', (e) => { if (e.target.files.length > 0) handleFileUpload(e.target.files[0]); });

elements.clearFileBtn.addEventListener('click', (e) => { e.stopPropagation(); resetInput(); });

function handleFileUpload(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            currentProblem = parseProblem(e.target.result);
            elements.fileName.textContent = file.name;
            elements.uploadArea.style.display = 'none';
            elements.fileInfo.style.display = 'flex';
            updateStats();
            showToast('File loaded successfully', 'success');
        } catch (error) { showToast('Error parsing file', 'error'); }
    };
    reader.readAsText(file);
}

function resetInput() {
    elements.fileInput.value = '';
    elements.fileInfo.style.display = 'none';
    elements.uploadArea.style.display = 'block';
    currentProblem = null;
    updateStats();
}

// ===================================
// Generator & Solver
// ===================================
elements.generateBtn.addEventListener('click', () => {
    const numJobs = parseInt(elements.numJobs.value);
    const numMachines = parseInt(elements.numMachines.value);
    const minDur = parseInt(elements.minDuration.value);
    const maxDur = parseInt(elements.maxDuration.value);
    currentProblem = generateRandomProblem(numJobs, numMachines, minDur, maxDur);
    updateStats();
    logActivity(`Generated random problem (${numJobs}J x ${numMachines}M)`);
    showToast('Problem generated', 'success');
});

function generateRandomProblem(numJobs, numMachines, minDur, maxDur) {
    const jobs = [];
    for (let i = 0; i < numJobs; i++) {
        const machines = Array.from({ length: numMachines }, (_, i) => i);
        for (let j = machines.length - 1; j > 0; j--) {
            const k = Math.floor(Math.random() * (j + 1));
            [machines[j], machines[k]] = [machines[k], machines[j]];
        }
        const operations = machines.map(machineId => ({
            machineId,
            duration: Math.floor(Math.random() * (maxDur - minDur + 1)) + minDur
        }));
        jobs.push(operations);
    }
    return { numJobs, numMachines, jobs };
}

elements.solveBtn.addEventListener('click', async () => {
    if (!currentProblem) return showToast('No problem loaded', 'error');
    elements.solveBtn.disabled = true;
    elements.solveBtn.textContent = 'Solving...';
    try {
        const problemString = problemToString(currentProblem);
        let result;

        if (window.electronAPI) {
            const response = await window.electronAPI.solve(problemString);
            // Check if response is a string (JSON) or object with error
            if (typeof response === 'object' && response.error) {
                throw new Error(response.error);
            }
            // If it's a string, parse it. If it's already an object (unlikely from stdout but possible if I changed main.js), handle it.
            // In main.js I resolve with stdout (string).
            result = JSON.parse(response);
        } else {
            const response = await fetch('/api/solve', { method: 'POST', body: problemString });
            if (!response.ok) throw new Error('Solver failed');
            result = await response.json();
        }

        currentSolution = result;
        renderGanttChart(result);
        updateScheduleTable(result);
        document.querySelector('[data-target="schedule"]').click();
        showToast('Problem solved successfully', 'success');
        if (result.makespan) elements.dashMakespan.textContent = result.makespan;
    } catch (error) {
        console.error(error);
        showToast('Error solving problem', 'error');
    } finally {
        elements.solveBtn.disabled = false;
        elements.solveBtn.textContent = 'Run Solver';
    }
});

function problemToString(problem) {
    let str = `${problem.numJobs} ${problem.numMachines}\n`;
    problem.jobs.forEach(job => {
        str += job.map(op => `${op.machineId} ${op.duration}`).join(' ') + '\n';
    });
    return str;
}

function renderGanttChart(solution) {
    const container = elements.ganttChart;
    container.innerHTML = '';
    const machineGroups = {};
    solution.schedule.forEach(op => {
        if (!machineGroups[op.machineId]) machineGroups[op.machineId] = [];
        machineGroups[op.machineId].push(op);
    });
    const maxTime = solution.makespan || Math.max(...solution.schedule.map(op => op.endTime));

    Object.keys(machineGroups).sort((a, b) => a - b).forEach(mId => {
        const row = document.createElement('div');
        row.className = 'gantt-row';
        const label = document.createElement('div');
        label.textContent = `Machine ${mId}`;
        label.style.cssText = 'position:absolute; left:-90px; top:50%; transform:translateY(-50%); color:var(--text-secondary); font-size:12px;';
        row.appendChild(label);
        machineGroups[mId].forEach(op => {
            const bar = document.createElement('div');
            bar.className = 'gantt-bar';
            bar.style.left = `${(op.startTime / maxTime) * 100}%`;
            bar.style.width = `${((op.endTime - op.startTime) / maxTime) * 100}%`;
            bar.style.background = `hsl(${op.jobId * 137 % 360}, 70%, 60%)`;
            bar.title = `Job ${op.jobId} (${op.startTime}-${op.endTime})`;
            row.appendChild(bar);
        });
        container.appendChild(row);
    });
}

function updateScheduleTable(solution) {
    const tbody = elements.scheduleTableBody;
    tbody.innerHTML = '';
    solution.schedule.sort((a, b) => a.startTime - b.startTime).forEach(op => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${op.jobId}</td><td>${op.opId}</td><td>${op.machineId}</td><td>${op.duration}</td><td><span class="status-badge success">Scheduled</span></td><td>${op.startTime} - ${op.endTime}</td>`;
        tbody.appendChild(tr);
    });
}

elements.loadManualBtn.addEventListener('click', () => {
    const content = elements.manualInput.value.trim();
    if (!content) return showToast('Please enter data', 'error');
    try {
        currentProblem = parseProblem(content);
        updateStats();
        showToast('Manual data loaded', 'success');
    } catch (error) { showToast('Invalid format', 'error'); }
});

function parseProblem(content) {
    const lines = content.trim().split('\n').filter(l => l.trim());
    const [numJobs, numMachines] = lines[0].trim().split(/\s+/).map(Number);
    const jobs = [];
    for (let i = 1; i <= numJobs; i++) {
        const values = lines[i].trim().split(/\s+/).map(Number);
        const operations = [];
        for (let j = 0; j < values.length; j += 2) operations.push({ machineId: values[j], duration: values[j + 1] });
        jobs.push(operations);
    }
    return { numJobs, numMachines, jobs };
}

function logActivity(text) {
    const item = document.createElement('div');
    item.style.padding = '12px';
    item.style.borderBottom = '1px solid var(--border-color)';
    item.style.color = 'var(--text-secondary)';
    item.innerHTML = `• ${text} <span style="float:right; opacity:0.5; font-size:12px">Just now</span>`;
    const list = elements.activityList;
    if (list.children[0]?.classList.contains('empty-state')) list.innerHTML = '';
    list.prepend(item);
}

function showToast(msg, type) {
    const toast = document.createElement('div');
    toast.textContent = msg;
    toast.style.cssText = `position:fixed; bottom:20px; right:20px; padding:12px 24px; border-radius:8px; color:#fff; font-weight:500; z-index:1000; animation:fadeIn 0.3s ease; background:${type === 'success' ? 'var(--accent-green)' : type === 'error' ? 'var(--accent-red)' : 'var(--accent-blue)'};`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function updateStats() {
    if (currentProblem) {
        elements.dashJobs.textContent = currentProblem.numJobs;
        elements.dashMachines.textContent = currentProblem.numMachines;
        elements.solveBtn.disabled = false;
    } else {
        elements.dashJobs.textContent = '-';
        elements.dashMachines.textContent = '-';
        elements.dashMakespan.textContent = '-';
        elements.solveBtn.disabled = true;
    }
}

document.getElementById('currentDate').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
updateStats();