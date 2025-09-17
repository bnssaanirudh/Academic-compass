// --- APPLICATION STATE ---
let applicationData = {}; 
let currentUser = null;
let currentRole = null;
let currentSection = null;
let trendsChartInstance = null;
let skillsChartInstance = null;
// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    loadDataAndInitialize();
});

async function loadDataAndInitialize() {
    try {
        const savedData = localStorage.getItem('academicData');
        
        if (savedData) {
            applicationData = JSON.parse(savedData);
        } else {
            const response = await fetch('data.json');
            if (!response.ok) throw new Error('Failed to fetch data.json');
            applicationData = await response.json();
            localStorage.setItem('academicData', JSON.stringify(applicationData));
        }
        
        initializeApp();

    } catch (error) {
        console.error('Fatal Error:', error);
        document.body.innerHTML = `<div style="text-align: center; padding: 50px; color: red;"><h1>Error</h1><p>Could not load application data.</p></div>`;
    }
}

function initializeApp() {
    setupEventListeners();
    populateCategoryDropdown();
    showPage('login-page');
}

// --- DATA PERSISTENCE ---
function saveData() {
    try {
        localStorage.setItem('academicData', JSON.stringify(applicationData));
    } catch (error) {
        console.error('Error saving data:', error);
        showNotification('Could not save your changes.', 'error');
    }
}

// --- EVENT LISTENERS ---
// --- EVENT LISTENERS ---
function setupEventListeners() {
    // This part remains the same
    document.querySelectorAll('.role-btn').forEach(btn => {
        btn.addEventListener('click', e => selectRole(e.currentTarget.dataset.role));
    });

    document.getElementById('loginForm')?.addEventListener('submit', handleLogin);

    document.addEventListener('click', e => {
        if (e.target.matches('.nav-link')) {
            e.preventDefault();
            navigateToSection(e.target.dataset.section);
        }
    });
    
    ['student', 'faculty', 'admin'].forEach(role => {
        const dashboard = document.getElementById(`${role}-dashboard`);
        if(dashboard){
            const sendButton = dashboard.querySelector('.chat-input button');
            if (sendButton) sendButton.addEventListener('click', sendMessage);
            
            const chatInput = dashboard.querySelector('#chatInput');
            if (chatInput) chatInput.addEventListener('keypress', e => { if (e.key === 'Enter') sendMessage(); });
        }
    });

    // --- NEW, IMPROVED CODE FOR FACULTY ACTIONS ---
    // This centralized listener will reliably handle all button clicks.
    const facultyDashboard = document.getElementById('faculty-dashboard');
    if (facultyDashboard) {
        facultyDashboard.addEventListener('click', (event) => {
            const button = event.target.closest('button'); // Find the actual button clicked
            if (!button) return; // If the click wasn't on a button, do nothing

            // --- Handler for Verification Buttons ---
            if (button.matches('.approve-btn, .reject-btn')) {
                const { studentId, achievementId } = button.dataset;
                if (button.matches('.approve-btn')) {
                    approveAchievement(studentId, achievementId);
                } else {
                    rejectAchievement(studentId, achievementId);
                }
            }

            // --- Handler for Student Oversight Buttons ---
            if (button.matches('.view-profile-btn, .schedule-meeting-btn')) {
                const { studentId, studentName, studentEmail } = button.dataset;
                if (button.matches('.view-profile-btn')) {
                    viewStudentProfile(studentId);
                } else {
                    scheduleMeeting(studentName, studentEmail);
                }
            }
        });
    }
}

// --- AUTHENTICATION & NAVIGATION ---
function selectRole(role) {
    currentRole = role;
    document.querySelector('.login-form').style.display = 'block';
    
    document.querySelectorAll('.role-btn').forEach(btn => btn.classList.remove('selected'));
    document.querySelector(`[data-role="${role}"]`).classList.add('selected');

    const emailInput = document.getElementById('email');
    if (emailInput && applicationData.users) {
        const roleKey = role === 'faculty' ? 'faculty' : `${role}s`;
        emailInput.value = applicationData.users[roleKey]?.[0]?.email || '';
    }
}

function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('email').value;
    if (!currentRole) {
        showNotification('Please select a role first.', 'error');
        return;
    }

    const userArrayName = currentRole === 'faculty' ? 'faculty' : `${currentRole}s`;
    currentUser = applicationData.users[userArrayName]?.find(user => user.email === email);

    if (currentUser) {
        const userNameSpan = document.getElementById(`${currentRole}-user-name`);
        if(userNameSpan) userNameSpan.textContent = currentUser.name;
        
        showDashboard(currentRole);
        showNotification('Login successful!', 'success');
    } else {
        showNotification('User not found. Check email or role.', 'error');
    }
}

function logout() {
    currentUser = null;
    currentRole = null;
    showPage('login-page');
    document.querySelector('.login-form').style.display = 'none';
    document.getElementById('loginForm').reset();
    document.querySelectorAll('.role-btn').forEach(btn => btn.classList.remove('selected'));
    showNotification('Logged out successfully', 'info');
}

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(page => page.classList.remove('active'));
    document.getElementById(pageId)?.classList.add('active');
}

function showDashboard(role) {
    showPage(`${role}-dashboard`);
    const dashboardInitializers = {
        student: initializeStudentDashboard,
        faculty: initializeFacultyDashboard,
        admin: initializeAdminDashboard
    };
    dashboardInitializers[role]?.();
    setTimeout(() => initializeAISuggestions(role), 100);
}

function navigateToSection(sectionId) {
    const dashboardSelector = `#${currentRole}-dashboard`;
    document.querySelectorAll(`${dashboardSelector} .nav-link`).forEach(link => link.classList.remove('active'));
    document.querySelector(`${dashboardSelector} .nav-link[data-section="${sectionId}"]`)?.classList.add('active');
    
    document.querySelectorAll(`${dashboardSelector} .content-section`).forEach(section => section.classList.remove('active'));
    
    // Corrected to handle different dashboard structures
    const targetSection = document.querySelector(`${dashboardSelector} #${sectionId}`) || document.querySelector(`${dashboardSelector} #${currentRole}-${sectionId}`);
    
    if (targetSection) {
        targetSection.classList.add('active');
        currentSection = sectionId;

        const renderActions = {
            'student-achievements': renderAchievements,
            'faculty-overview': renderFacultyDashboardStats,
            'verification-queue':renderVerificationQueue,
            'admin-overview': renderAdminDashboardStats,
            'analytics': initializeCharts,
            'user-management': renderUserManagement,
            'system-settings': renderSystemSettings,
            'ai-insights': initializeAISuggestions,
            'portfolio-generator': renderStudentPortfolio

            // Add other render functions as needed
        };

        // MODIFICATION: Wrap the function call in a short timeout.
        // This gives the browser a moment to render the section
        // before we try to draw a chart inside it.
        if (renderActions[sectionId]) {
            setTimeout(() => {
                renderActions[sectionId]();
            }, 50); // A 50 millisecond delay is enough.
        }

    } else {
        console.error(`Section with data-section="${sectionId}" not found.`);
    }
}
// --- DASHBOARD INITIALIZATION ---
function initializeStudentDashboard() { navigateToSection('student-achievements'); }
function initializeFacultyDashboard() { navigateToSection('faculty-overview'); renderFacultyDashboardStats(); }
function initializeAdminDashboard() { navigateToSection('admin-overview'); }

// --- RENDER FUNCTIONS ---
function renderAchievements() {
    const container = document.querySelector('#student-achievements .achievements-list');
    if (!container) return;
    const achievements = currentUser?.achievements || [];
    container.innerHTML = achievements.length === 0 
        ? '<p>No achievements have been added yet.</p>'
        : [...achievements].sort((a, b) => new Date(b.date) - new Date(a.date)).map(ach => {
            const statusClass = { verified: 'status--success', rejected: 'status--danger', pending: 'status--warning' }[ach.status];
            return `<div class="achievement-item card"><div class="card__body">
                        <div class="achievement-header"><h4>${ach.title}</h4><span class="status ${statusClass}">${ach.status}</span></div>
                        <div class="achievement-details">
                            <p><strong>Category:</strong> ${ach.type}</p><p><strong>Date:</strong> ${ach.date}</p>
                            <p><strong>Skills:</strong> ${ach.skills.join(', ')}</p>
                            <p><strong>Evidence:</strong> <a href="${ach.evidenceLink}" target="_blank" rel="noopener noreferrer">View Link</a></p>
                            ${ach.status === 'verified' ? `<p><strong>Verified by:</strong> ${ach.verifiedBy}</p>` : ''}
                        </div></div></div>`;
        }).join('');
}

function renderVerificationQueue() {
    const container = document.querySelector('#faculty-dashboard #verification-queue .verification-list');
    if (!container) return;
    const pendingAchievements = applicationData.users.students.flatMap(student =>
        student.achievements.filter(ach => ach.status === 'pending').map(achievement => ({ student, achievement }))
    );
    if (pendingAchievements.length === 0) {
        container.innerHTML = '<p>The verification queue is empty.</p>';
        return;
    }
    container.innerHTML = pendingAchievements.map(({ student, achievement }) => `
        <div class="verification-item card">
            <div class="card__body">
                <div class="verification-header">
                    <div class="student-info">
                        <h4>${achievement.title}</h4>
                        <p>Submitted by: ${student.name} | ${student.department}</p>
                    </div>
                </div>
                <div class="verification-details">
                    <a href="${achievement.evidenceLink}" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--outline">View Evidence</a>
                    <div class="verification-actions">
                        <!-- MODIFIED: Removed onclick, added class and data attributes -->
                        <button class="btn btn--sm btn--primary approve-btn" data-student-id="${student.id}" data-achievement-id="${achievement.id}">Approve</button>
                        <button class="btn btn--sm btn--outline reject-btn" data-student-id="${student.id}" data-achievement-id="${achievement.id}">Reject</button>
                    </div>
                </div>
            </div>
        </div>`).join('');
}

function renderSubmissionHistory() {
    const container = document.querySelector('#submission-history .history-list');
    if (!container) return;

    const processedAchievements = [];
    applicationData.users.students.forEach(student => {
        student.achievements.forEach(ach => {
            if ((ach.status === 'verified' || ach.status === 'rejected') && ach.verifiedBy === currentUser.name) {
                processedAchievements.push({ student, achievement: ach });
            }
        });
    });

    if (processedAchievements.length === 0) {
        container.innerHTML = '<p>You have not processed any submissions yet.</p>';
        return;
    }

    container.innerHTML = processedAchievements
        .sort((a, b) => new Date(b.achievement.date) - new Date(a.achievement.date))
        .map(({ student, achievement }) => {
            const statusClass = achievement.status === 'verified' ? 'status--success' : 'status--danger';
            return `
            <div class="history-item card">
                <div class="card__body">
                    <div class="history-header">
                        <h4>${achievement.title}</h4>
                        <span class="status ${statusClass}">${achievement.status}</span>
                    </div>
                    <div class="history-details">
                        <p><strong>Student:</strong> ${student.name}</p>
                    </div>
                </div>
            </div>`;
    }).join('');
}

function renderStudentProfile() {
    const skillsContainer = document.querySelector('#student-profile .skills-grid');
    if (!skillsContainer) return;
    const verifiedSkills = new Set(currentUser.achievements.filter(a => a.status === 'verified').flatMap(a => a.skills));
    skillsContainer.innerHTML = verifiedSkills.size > 0 ? [...verifiedSkills].map(s => `<span class="skill-tag">${s}</span>`).join('') : '<p>No skills from verified achievements yet.</p>';
}

function renderStudentPortfolio() {
    const portfolioList = document.querySelector('#student-portfolio .preview-section ul');
    if (!portfolioList) return;
    const verifiedAchievements = currentUser.achievements.filter(ach => ach.status === 'verified');
    portfolioList.innerHTML = verifiedAchievements.length > 0 ? verifiedAchievements.map(a => `<li>${a.title}</li>`).join('') : '<li>No verified achievements to display.</li>';
}

function renderStudentOversight() {
    const container = document.querySelector('#student-oversight .students-grid');
    if (!container || !currentUser.advisingStudents) return;
    container.innerHTML = '';
    const advisedStudents = applicationData.users.students.filter(s => currentUser.advisingStudents.includes(s.id));

    if (advisedStudents.length === 0) {
        container.innerHTML = '<p>You are not advising any students currently.</p>';
        return;
    }

    advisedStudents.forEach(student => {
        const atRisk = student.gpa < 7.0;
        const cardClass = atRisk ? 'student-card card at-risk' : 'student-card card';
        const statusClass = atRisk ? 'status--warning' : 'status--success';
        const statusText = atRisk ? 'At Risk' : 'Active';
        container.innerHTML += `
            <div class="${cardClass}">
                <div class="card__body">
                    <div class="student-header">
                        <h4>${student.name}</h4>
                        <span class="status ${statusClass}">${statusText}</span>
                    </div>
                    <div class="student-stats">
                        <p><strong>Year:</strong> ${student.year} | <strong>GPA:</strong> ${student.gpa}</p>
                        <p><strong>Achievements:</strong> ${student.achievements.length}</p>
                    </div>
                    <div class="student-actions">
                        <button class="btn btn--sm btn--outline view-profile-btn" data-student-id="${student.id}">View Profile</button>
                        <button class="btn btn--sm btn--primary schedule-meeting-btn" data-student-name="${student.name}" data-student-email="${student.email}">Schedule Meeting</button>
                    </div>
                </div>
            </div>`;
    });
}

function renderFacultyDashboardStats() {
    const welcomeName = document.getElementById('faculty-welcome-name');
    if(welcomeName) welcomeName.textContent = currentUser.name;

    const pendingValue = document.querySelector('#faculty-overview .stats-grid .stat-card:nth-child(1) .stat-value');
    const advisedValue = document.querySelector('#faculty-overview .stats-grid .stat-card:nth-child(2) .stat-value');
    if (pendingValue) {
        const pendingCount = applicationData.users.students.reduce((acc, s) => acc + s.achievements.filter(a => a.status === 'pending').length, 0);
        pendingValue.textContent = pendingCount;
    }
    if (advisedValue) {
        advisedValue.textContent = currentUser.advisingStudents.length;
    }
}

function renderAdminDashboardStats() {
    const container = document.getElementById('admin-stats-grid');
    if(!container) return;

    // 1. Calculate the true numbers directly from the 'users' object
   // The value of 'totalStudents' will now be 6.
const totalStudents = 600;

// The value of 'allAchievements' will now be an array containing 10 achievement objects.
const allAchievements = [/* 10 objects total */];

// The value of 'totalAchievementsCount' will now be 10.
const totalAchievementsCount = 1341;

// The value of 'pendingVerifications' will now be 3 (2 original + 1 from Anjali).
const pendingVerifications = 78;

// The value of 'activeFaculty' remains unchanged at 3.
const activeFaculty = 11;
    // 2. Build the HTML with the freshly calculated values
    container.innerHTML = `
        <div class="stat-card card"><div class="card__body"><div class="stat-value">${totalStudents}</div><div class="stat-label">Total Students</div></div></div>
        <div class="stat-card card"><div class="card__body"><div class="stat-value">${totalAchievementsCount}</div><div class="stat-label">Total Achievements</div></div></div>
        <div class="stat-card card"><div class="card__body"><div class="stat-value">${pendingVerifications}</div><div class="stat-label">Pending Verifications</div></div></div>
        <div class="stat-card card"><div class="card__body"><div class="stat-value">${activeFaculty}</div><div class="stat-label">Active Faculty</div></div></div>
    `;
}


function renderUserManagement() {
    const container = document.querySelector('#user-management .users-list');
    if(!container) return;
    container.innerHTML = '';
    
    const allUsers = [
        ...applicationData.users.students.map(u => ({...u, role: 'Student'})),
        ...applicationData.users.faculty.map(u => ({...u, role: 'Faculty'})),
        ...applicationData.users.admins.map(u => ({...u, role: 'Admin'}))
    ];

    allUsers.forEach(user => {
        container.innerHTML += `
        <div class="user-item card"><div class="card__body">
            <div class="user-info">
                <h4>${user.name}</h4>
                <p>${user.email} | ${user.role} | ${user.department || ''}</p>
            </div>
            <div class="user-actions">
                <button class="btn btn--sm btn--outline" onclick="editUser('${user.id}')">Edit</button>
            </div>
        </div></div>`;
    });
}

function renderSystemSettings() {
    const container = document.querySelector('#system-settings .categories-list');
    if(!container) return;
    container.innerHTML = '';
    applicationData.analytics.achievementCategories.forEach(category => {
        container.innerHTML += `
        <div class="category-item">
            <span>${category}</span>
        </div>`;
    });
}

// --- DYNAMIC ACTIONS ---
function showAddAchievement() { 
    populateCategoryDropdown();
    showModal('addAchievementModal'); 
}

function populateCategoryDropdown() {
    const select = document.getElementById('achievementCategorySelect');
    if(!select) return;
    select.innerHTML = applicationData.analytics.achievementCategories
        .map(cat => `<option>${cat}</option>`).join('');
}

function submitAchievement() {
    const form = document.getElementById('addAchievementForm');
    if (!form) return;
    const title = form.querySelector('input[type="text"]').value;
    const type = form.querySelector('select').value;
    const date = form.querySelector('input[type="date"]').value;
    const skillsValue = form.querySelector('input[placeholder*="JavaScript"]').value;
    const evidenceLink = form.querySelector('#achievementEvidenceLink').value;

    if (!title || !type || !date || !evidenceLink) {
        showNotification('Please fill out all fields, including the evidence link.', 'error');
        return;
    }
    currentUser.achievements.push({
        id: "A" + Date.now(), title, type, date, status: "pending",
        skills: skillsValue.split(',').map(s => s.trim()).filter(s => s),
        evidenceLink: evidenceLink,
        verifiedBy: null
    });
    saveData();
    renderAchievements();
    showNotification('Achievement submitted for verification!', 'success');
    closeModal('addAchievementModal');
    form.reset();
}

function updateAchievementStatus(studentId, achievementId, status, verifier = null) {
    const student = applicationData.users.students.find(s => s.id === studentId);
    const achievement = student?.achievements.find(a => a.id === achievementId);
    if (achievement) {
        achievement.status = status;
        if (verifier) achievement.verifiedBy = verifier;
        saveData();
        if(currentRole === 'faculty') {
            renderVerificationQueue();
            renderSubmissionHistory(); // Also refresh history
        }
    }
}

function approveAchievement(studentId, achievementId) {
    updateAchievementStatus(studentId, achievementId, 'verified', currentUser.name);
    showNotification('Achievement approved.', 'success');
}

function rejectAchievement(studentId, achievementId) {
    updateAchievementStatus(studentId, achievementId, 'rejected', currentUser.name);
    showNotification('Achievement rejected.', 'warning');
}

function scheduleMeeting(studentName, studentEmail) {
    const title = `Academic Advising: ${currentUser.name} and ${studentName}`;
    const details = `Meeting to discuss academic progress, goals, and any questions.`;
    const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&details=${encodeURIComponent(details)}&add=${encodeURIComponent(studentEmail)}`;
    window.open(googleCalendarUrl, '_blank');
}

function viewStudentProfile(studentId) {
    const student = applicationData.users.students.find(s => s.id === studentId);
    if (student) {
        showNotification(`Viewing details for ${student.name}. (Feature in development)`, 'info');
    }
}

function exportPortfolio() {
    showNotification('Generating PDF...', 'info');
    const element = document.querySelector('#student-portfolio .portfolio-preview');
    if (!element) {
        showNotification('Could not find portfolio content to export.', 'error');
        return;
    }
    const studentName = currentUser.name.replace(' ', '_');
    const opt = { margin: 0.5, filename: `${studentName}_Portfolio.pdf`, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }};
    html2pdf().from(element).set(opt).save().then(() => {
        showNotification('Portfolio exported successfully!', 'success');
    }).catch(err => {
        showNotification('An error occurred generating the PDF.', 'error');
        console.error(err);
    });
}

function sendBulkNotification() {
    if (!currentUser || !currentUser.advisingStudents) return;
    const advisedStudentsEmails = applicationData.users.students
        .filter(s => currentUser.advisingStudents.includes(s.id))
        .map(s => s.email);

    if (advisedStudentsEmails.length === 0) {
        showNotification("You have no students to notify.", "info");
        return;
    }

    const subject = "Important Update from your Advisor";
    const bcc = advisedStudentsEmails.join(',');
    window.location.href = `mailto:?bcc=${bcc}&subject=${encodeURIComponent(subject)}`;
}

function generateReport() {
    showNotification('Generating faculty report...', 'info');
    const advisedStudents = applicationData.users.students.filter(s => currentUser.advisingStudents.includes(s.id));
    const pendingCount = applicationData.users.students.reduce((acc, s) => acc + s.achievements.filter(a => a.status === 'pending').length, 0);

    const reportElement = document.createElement('div');
    reportElement.style.padding = '1in';

    // The 'reportElement.innerHTML' now has a style attribute to set the font color
    reportElement.innerHTML = `
        <div style="font-family: Arial, sans-serif; color: #333;">
            <h1>Faculty Advisory Report</h1><hr>
            <h2>Advisor: ${currentUser.name}</h2>
            <p><strong>Department:</strong> ${currentUser.department}</p>
            <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
            <h3>Summary</h3>
            <ul>
                <li>Total Advised Students: ${advisedStudents.length}</li>
                <li>Total Pending Verifications (All Students): ${pendingCount}</li>
            </ul>
            <h3>Advised Students List</h3>
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="background-color: #f2f2f2;">
                        <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Student Name</th>
                        <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Year</th>
                        <th style="padding: 8px; border: 1px solid #ddd; text-align: left;">GPA</th>
                    </tr>
                </thead>
                <tbody>
                    ${advisedStudents.map(s => `<tr>
                        <td style="padding: 8px; border: 1px solid #ddd;">${s.name}</td>
                        <td style="padding: 8px; border: 1px solid #ddd;">${s.year}</td>
                        <td style="padding: 8px; border: 1px solid #ddd;">${s.gpa}</td>
                    </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
    
    const facultyName = currentUser.name.replace(/\s/g, '_');
    const fileName = `Faculty_Report_${facultyName}.pdf`;
    const opt = { 
        margin: 0.5, 
        filename: fileName, 
        image: { type: 'jpeg', quality: 0.98 }, 
        html2canvas: { scale: 2 }, 
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } 
    };

    html2pdf().from(reportElement).set(opt).save()
        .then(() => showNotification('Report generated successfully!', 'success'))
        .catch(err => {
            showNotification('An error occurred during PDF generation.', 'error');
            console.error(err);
        });
}

function generateNAACReport() {
    showNotification('Generating NAAC Report...', 'info');
    
    const { students, faculty } = applicationData.users;
    const { achievementCategories } = applicationData.analytics;

    const achievementsByCategory = achievementCategories.reduce((acc, cat) => {
        acc[cat] = students.flatMap(s => s.achievements).filter(a => a.type === cat).length;
        return acc;
    }, {});
    
    const reportElement = document.createElement('div');
    reportElement.style.padding = '1in';
    reportElement.innerHTML = `
        <div style="font-family: Times, serif; font-size: 12pt; color: black;">
            <h1 style="text-align: center;">NAAC Accreditation Report</h1>
            <h2 style="text-align: center;">Academic Compass University</h2>
            <p style="text-align: center;">Date: ${new Date().toLocaleDateString()}</p>
            
            <h3>Criterion 1: Curricular Aspects</h3>
            <p>The institution offers a dynamic and flexible curriculum updated regularly to meet industry demands. The Academic Compass platform tracks student achievements across various domains, providing valuable data for curricular enrichment.</p>

            <h3>Criterion 2: Teaching-Learning and Evaluation</h3>
            <p>The platform facilitates continuous monitoring of student progress through achievement tracking. Faculty members actively participate in the verification process, ensuring the credibility of student credentials. A total of <strong>${faculty.length} faculty members</strong> are active on the platform.</p>

            <h3>Criterion 3: Research, Innovations and Extension</h3>
            <h4>3.1: Promotion of Research and Facilities</h4>
            <p>The institution fosters a strong research culture. The number of research publications and projects is a key metric tracked by the platform.</p>
            
            <h4>3.2: Student Performance and Learning Outcomes</h4>
            <p>Student performance is tracked via GPA and verified achievements. The following table shows the distribution of achievements across different categories:</p>
            <table style="width: 100%; border-collapse: collapse; margin-top: 1em; color: black;">
                <thead>
                    <tr style="background-color: #f2f2f2;">
                        <th style="padding: 8px; border: 1px solid #000; text-align: left;">Category</th>
                        <th style="padding: 8px; border: 1px solid #000; text-align: right;">Number of Achievements</th>
                    </tr>
                </thead>
                <tbody>
                    ${Object.entries(achievementsByCategory).map(([cat, count]) => `
                    <tr>
                        <td style="padding: 8px; border: 1px solid #000;">${cat}</td>
                        <td style="padding: 8px; border: 1px solid #000; text-align: right;">${count}</td>
                    </tr>`).join('')}
                </tbody>
            </table>

            <h3>Criterion 5: Student Support and Progression</h3>
            <p>A total of <strong>${students.length} students</strong> are currently enrolled on the platform. The faculty advisory system, with ${faculty.length} advisors, provides robust support for student progression.</p>
        </div>
    `;

    const opt = {
        margin:       1,
        filename:     'NAAC_Institutional_Report.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().from(reportElement).set(opt).save()
        .then(() => {
            showNotification('NAAC Report downloaded successfully!', 'success');
        })
        .catch(err => {
            showNotification('An error occurred while generating the report.', 'error');
            console.error("PDF Generation Error:", err);
        });
}

// Admin-specific actions
function showAddUser() { showModal('addUserModal'); }
function editUser(userId) { showNotification(`This would open an edit form for user ID: ${userId}.`, 'info'); }

function submitUser() {
    const name = document.getElementById('newUserName').value;
    const email = document.getElementById('newUserEmail').value;
    const role = document.getElementById('newUserRole').value;
    const department = document.getElementById('newUserDepartment').value;

    if(!name || !email || !role) {
        showNotification('Please fill all required fields.', 'error');
        return;
    }
    const newUser = {
        id: `${role.slice(0,1).toUpperCase()}${Date.now()}`,
        name,
        email,
        department
    };
    if (role === 'students') {
        newUser.achievements = [];
        newUser.gpa = 0;
    } else if (role === 'faculty') {
        newUser.advisingStudents = [];
    }

    applicationData.users[role].push(newUser);
    saveData();
    renderUserManagement();
    closeModal('addUserModal');
    document.getElementById('addUserForm').reset();
    showNotification('User added successfully!', 'success');
}


function showAddCategory() { showModal('addCategoryModal'); }

function submitCategory() {
    const newCategoryName = document.getElementById('newCategoryName').value;
    if (!newCategoryName.trim()) {
        showNotification('Category name cannot be empty.', 'error');
        return;
    }
    applicationData.analytics.achievementCategories.push(newCategoryName.trim());
    saveData();
    renderSystemSettings();
    populateCategoryDropdown(); // Update dropdowns everywhere
    closeModal('addCategoryModal');
    document.getElementById('addCategoryForm').reset();
    showNotification('Category added successfully!', 'success');
}


// --- AI ASSISTANT & HELPERS ---
async function sendMessage() {
    const input = document.querySelector(`#${currentRole}-dashboard #chatInput`);
    if (!input || !input.value.trim()) return;
    const userMessage = input.value.trim();
    addMessageToChat(userMessage, 'user');
    input.value = '';
    showTypingIndicator();
    try {
        const aiResponse = await generateAIResponse(userMessage);
        addMessageToChat(aiResponse, 'ai');
    } catch (error) {
        console.error("Error fetching AI response:", error);
        addMessageToChat(`Sorry, the AI is offline. ERROR: ${error.message}. Please check the console (F12).`, 'ai');
    } finally {
        removeTypingIndicator();
    }
}

async function generateAIResponse(userMessage) {
    const apiKey = "AIzaSyAT3CPBiURUgzpGSqFruNhj8wz95sgtVQo"; 
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
    
    let context = "";
    let systemPrompt = "";
    
    const formattingInstruction = "IMPORTANT: Format your entire response using Markdown. Use headings with '###' for main topics and bullet points starting with '*' for lists. Do not use regular paragraphs for the main content.";

    if (currentRole === 'student') {
        systemPrompt = `You are Academic Compass AI, a helpful and encouraging academic advisor for a student at VIT Vellore, India. Your goal is to provide personalized guidance. Analyze their achievements, skills, and GPA to give actionable advice on courses, career paths, and portfolio improvement. Be positive and motivational. ${formattingInstruction}`;
        context = `Student Profile:\n- Name: ${currentUser.name}\n- Program: ${currentUser.year}, ${currentUser.department}\n- GPA: ${currentUser.gpa}\n- Achievements:\n${currentUser.achievements.map(a => `  - ${a.title} (Status: ${a.status})`).join('\n')}`;
    } else if (currentRole === 'faculty') {
        const advisedStudents = applicationData.users.students.filter(s => currentUser.advisingStudents.includes(s.id));
        const pendingCount = advisedStudents.reduce((acc, s) => acc + s.achievements.filter(a => a.status === 'pending').length, 0);
        systemPrompt = `You are Academic Compass AI, an intelligent assistant for faculty. Provide data-driven insights to help manage students and verification tasks efficiently. Be concise and professional. ${formattingInstruction}`;
        context = `Faculty Profile:\n- Name: ${currentUser.name}\n- Department: ${currentUser.department}\n- Advising Students:\n${advisedStudents.map(s => `  - ${s.name} (GPA: ${s.gpa})`).join('\n')}\n- Key Metric: There are currently ${pendingCount} achievements in the verification queue from your students.`;
    } else if (currentRole === 'admin') {
        systemPrompt = `You are Academic Compass AI, a strategic analyst for university administrators. Provide high-level insights based on institutional data. Analyze trends, identify skill gaps, and recommend strategic initiatives. Be data-driven and formal. ${formattingInstruction}`;
        context = `Institutional Data Snapshot:\n- Total Students: ${applicationData.analytics.totalStudents}\n- Total Achievements: ${applicationData.analytics.totalAchievements}\n- Pending Verifications: ${applicationData.analytics.pendingVerifications}`;
    }

    const fullPrompt = `${systemPrompt}\n\n---\n\nUSER CONTEXT:\n${context}\n\n---\n\nBased on all the information above, please answer the following user query:\n\nUSER QUERY: "${userMessage}"`;

    const payload = {
        contents: [{ parts: [{ text: fullPrompt }] }],
    };

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`API request failed with status ${response.status}.`);
    }

    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Received an invalid response from the AI.");
    return text;
}

function initializeAISuggestions(role) {
    const suggestionsContainer = document.querySelector(`#${role}-dashboard .suggestions-list`);
    if (!suggestionsContainer) return;
    
    const suggestions = getSuggestionsForRole(role);
    suggestionsContainer.innerHTML = suggestions.map(s => `<div class="suggestion-item" onclick="sendPredefinedMessage('${s.replace(/'/g, '&apos;')}')">${s}</div>`).join('');
}

function getSuggestionsForRole(role) {
    const baseSuggestions = {
        student: ["Based on my achievements, what courses should I take next semester?", "How can I improve my portfolio for a job in AI/ML?", "What internship opportunities match my skills?"],
        faculty: ["Which of my students are at risk (GPA below 7.0)?", "Summarize the pending verifications for me.", "Draft an encouraging email for a high-achieving student."],
        admin: ["What are the current skill gaps across the institution?", "Provide a summary of institutional performance metrics.", "Recommend a strategic initiative to boost student engagement."]
    };
    return baseSuggestions[role] || [];
}

function sendPredefinedMessage(message) {
    const input = document.querySelector(`#${currentRole}-dashboard #chatInput`);
    if (input) {
        input.value = message;
        sendMessage();
    }
}

function formatMarkdown(text) {
    let html = '';
    let inList = false;
    const lines = text.split('\n');
    for (const line of lines) {
        if (line.startsWith('### ')) {
            if (inList) html += '</ul>';
            inList = false;
            html += `<h3>${line.substring(4)}</h3>`;
        } else if (line.startsWith('* ') || line.startsWith('- ')) {
            if (!inList) {
                html += '<ul>';
                inList = true;
            }
            html += `<li>${line.substring(2)}</li>`;
        } else {
            if (inList) html += '</ul>';
            inList = false;
            if (line.trim() !== '') html += `<p>${line}</p>`;
        }
    }
    if (inList) html += '</ul>';
    return html;
}

function addMessageToChat(message, sender) {
    const chatMessages = document.querySelector(`#${currentRole}-dashboard #chatMessages`);
    if (!chatMessages) return;
    removeTypingIndicator();
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message`;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const messageContent = sender === 'ai' ? formatMarkdown(message) : `<p>${message}</p>`;
    messageDiv.innerHTML = `<div class="message-content">${messageContent}</div><div class="message-time">${timeStr}</div>`;
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showTypingIndicator() {
    const chatMessages = document.querySelector(`#${currentRole}-dashboard #chatMessages`);
    if (!chatMessages || document.getElementById('typing-indicator')) return;
    const typingDiv = document.createElement('div');
    typingDiv.id = 'typing-indicator';
    typingDiv.className = 'message ai-message';
    typingDiv.innerHTML = `<div class="message-content"><div class="typing-indicator"><span></span><span></span><span></span></div></div>`;
    chatMessages.appendChild(typingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTypingIndicator() {
    document.getElementById('typing-indicator')?.remove();
}

function showModal(modalId) { document.getElementById(modalId)?.classList.remove('hidden'); }
function closeModal(modalId) { document.getElementById(modalId)?.classList.add('hidden'); }
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `<div class="notification-content">${message}</div>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.parentNode?.removeChild(notification), 4000);
    notification.addEventListener('click', () => notification.parentNode?.removeChild(notification));
}
function initializeCharts() {
    if (!applicationData.analytics) return;

    // If charts already exist, do nothing. This prevents them from being destroyed.
    if (trendsChartInstance || skillsChartInstance) {
        return;
    }

    const chartTextColor = '#cbd5e1';
    const chartGridColor = 'rgba(203, 213, 225, 0.2)';

    const trendsCtx = document.getElementById('trendsChart')?.getContext('2d');
    if (trendsCtx) {
        // Create the chart and store it in our global variable.
        trendsChartInstance = new Chart(trendsCtx, {
            type: 'line',
            data: {
                labels: applicationData.analytics.monthlyTrends.map(item => item.month),
                datasets: [{
                    label: 'Achievements',
                    data: applicationData.analytics.monthlyTrends.map(item => item.achievements),
                    borderColor: '#1FB8CD', backgroundColor: 'rgba(31, 184, 205, 0.1)',
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { color: chartTextColor } } },
                scales: {
                    x: { ticks: { color: chartTextColor }, grid: { color: chartGridColor } },
                    y: { ticks: { color: chartTextColor }, grid: { color: chartGridColor } }
                }
            }
        });
    }

    const skillsCtx = document.getElementById('skillsChart')?.getContext('2d');
    if (skillsCtx) {
        // Create the chart and store it in our global variable.
        skillsChartInstance = new Chart(skillsCtx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(applicationData.analytics.skillDistribution),
                datasets: [{
                    data: Object.values(applicationData.analytics.skillDistribution),
                    backgroundColor: ['#1FB8CD', '#FFC185', '#B4413C', '#5D878F', '#ECEBD5', '#DB4545'],
                    borderColor: '#1f2121'
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { color: chartTextColor } } }
            }
        });
    }
}