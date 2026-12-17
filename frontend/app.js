
const API_BASE = "http://localhost:8080/api";

let currentUser = null;
let authMode = "login";
let activePage = "dashboard";
let editing = null;
let recommendedEmployees = [];
let kanbanTasks = [];
let draggedTaskId = null;

const $ = id => document.getElementById(id);


// =========================================
// API HELPER
// =========================================

const api = async (path, options = {}) => {

    const response = await fetch(API_BASE + path, {

        credentials: "include",

        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },

        ...options

    });

    const data = response.status === 204
        ? null
        : await response.json().catch(() => ({
            message: "Unexpected server response"
        }));

    if (!response.ok) {
        throw new Error(
            data?.message || `Request failed (${response.status})`
        );
    }

    return data;
};


// =========================================
// HTML ESCAPING
// =========================================

const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));


// =========================================
// TOAST MESSAGE
// =========================================

function toast(message) {

    const el = $("toast");

    if (!el) return;

    el.textContent = message;

    el.classList.add("show");

    setTimeout(() => {
        el.classList.remove("show");
    }, 2600);
}


// =========================================
// PAGE NAVIGATION
// =========================================

function showPage(page) {

    if (!currentUser) return;
    document.querySelector(".app-shell").classList.remove("auth-mode");

    if (currentUser.role === "SUPER_ADMIN" &&
        !["super-admin", "admin-users", "admin-audit", "team-health"].includes(page)) {
        toast("This section is available to platform administrators.");
        page = "super-admin";
    }

    if (currentUser.role === "EMPLOYEE" &&
        !["dashboard", "tasks", "queries"].includes(page)) {
        toast("This section is available to managers only.");
        page = "dashboard";
    }

    const pageElement = $(`${page}Page`);

    if (!pageElement) {
        console.error("Page element not found:", `${page}Page`);
        return;
    }

    activePage = page;

    document.querySelectorAll(".page").forEach(p => {
        p.classList.add("hidden");
    });

    pageElement.classList.remove("hidden");

    document.querySelectorAll(".nav-link").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.page === page
        );

    });

    const titles = {
        dashboard: "Dashboard",
        employees: "Employees",
        projects: "Projects",
        tasks: "Tasks",
        recommendations: "Workload optimizer",
        queries: "HR / Salary queries",
        "team-health": "Team Health Intelligence",
        "super-admin": "Platform overview",
        "admin-users": "User management",
        "admin-audit": "Audit logs"
    };

    $("pageTitle").textContent = titles[page] || "CollabSpace";

    loadPage(page);
}


// =========================================
// LOAD PAGE DATA
// =========================================



async function loadTeamHealth() {
    try {
        const data = await api("/team-health/overview");

        document.getElementById("healthEmployees").textContent =
            data.totalEmployees ?? 0;

        document.getElementById("healthCritical").textContent =
            data.criticalWorkloads ?? 0;

        document.getElementById("healthHigh").textContent =
            data.highWorkloads ?? 0;

        document.getElementById("healthOverdue").textContent =
            data.overdueTasks ?? 0;

        renderHealthWorkloads(data.workloadRisks || []);
        renderHealthDeadlines(data.deadlineRisks || []);
        renderHealthSkills(data.skillGaps || []);

    } catch (error) {
        console.error("Team health error:", error);
        showToast("Unable to load team health analysis.");
    }
}


function renderHealthWorkloads(items) {
    const container = document.getElementById("healthWorkloadList");

    if (!items.length) {
        container.innerHTML = `
            <div class="health-empty">
                <span class="health-empty-icon">✓</span>
                <div>
                    <strong>All workloads are within safe limits</strong>
                    <p>No employees currently have workload risks.</p>
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="health-item">
            <div>
                <strong>${esc(item.employee)}</strong>
                <p>${esc(item.department || "No department")}</p>
                <small>${esc(item.recommendation || "")}</small>
            </div>
            <div class="health-item-right">
                <strong>${Number(item.workload)}%</strong>
                <span class="risk-label ${
                    item.risk === "CRITICAL" ? "risk-critical" : "risk-high"
                }">${esc(item.risk)}</span>
            </div>
        </div>
    `).join("");
}

function renderHealthDeadlines(items) {
    const container = document.getElementById("healthDeadlineList");

    if (!items.length) {
        container.innerHTML = `
            <div class="health-empty">
                <span class="health-empty-icon">✓</span>
                <div>
                    <strong>No deadline risks detected</strong>
                    <p>There are no overdue or approaching deadlines requiring attention.</p>
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="health-item">
            <div>
                <strong>${esc(item.task)}</strong>
                <p>Assignee: ${esc(item.assignee || "Unassigned")}</p>
                <small>Due: ${esc(item.dueDate || "Not specified")}</small>
                <small>Progress: ${Number(item.progress)}%</small>
            </div>
            <div class="health-item-right">
                <span class="risk-label ${
                    item.risk === "OVERDUE" ? "risk-critical" : "risk-high"
                }">${esc(item.risk)}</span>
            </div>
        </div>
    `).join("");
}



function renderHealthSkills(items) {
    const container = document.getElementById("healthSkillList");

    if (!items.length) {
        container.innerHTML = `
            <div class="health-empty">
                <span class="health-empty-icon">✓</span>
                <div>
                    <strong>No skill gaps detected</strong>
                    <p>Current task assignments match employee skill profiles.</p>
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="health-item">
            <div>
                <strong>${esc(item.task)}</strong>
                <p>Assigned to: ${esc(item.employee)}</p>
                <div class="missing-skills">
                    ${item.missingSkills.map(skill =>
                        `<span>${esc(skill)}</span>`
                    ).join("")}
                </div>
                <small>${esc(item.recommendation)}</small>
            </div>
            <span class="risk-label risk-high">SKILL GAP</span>
        </div>
    `).join("");
}
    


async function loadPage(page) {

    try {

        if (page === "dashboard") {
            await loadDashboard();
        }

        if (page === "employees") {
            await loadEmployees();
        }

        if (page === "projects") {
            await loadProjects();
        }

        if (page === "tasks") {
            await loadTasks();
        }

        if (page === "queries") {
            await loadQueries();
        }
        if (page === "team-health") {
            await loadTeamHealth();
        }
        if (page === "super-admin") {
            await loadAdminOverview();
        }

        if (page === "admin-users") {
            await loadAdminUsers();
        }

        if (page === "admin-audit") {
            await loadAdminAuditLogs();
        }

    } catch (error) {

        toast(error.message);

    }
}


// =========================================
// SUPER ADMIN DASHBOARD
// =========================================

async function loadAdminOverview() {
    try {
        const data = await api("/admin/overview");

        const values = {
            adminTotalUsers: data.totalUsers,
            adminActiveUsers: data.activeUsers,
            adminInactiveUsers: data.inactiveUsers,
            adminTotalProjects: data.totalProjects,
            adminTotalTasks: data.totalTasks,
            adminCompletedTasks: data.completedTasks
        };

        Object.entries(values).forEach(([id, value]) => {
            const element = $(id);
            if (element) element.textContent = value ?? 0;
        });

        const roles = [
            ["Super Admins", data.superAdmins],
            ["HR Admins", data.hrAdmins],
            ["Managers", data.managers],
            ["Employees", data.employees]
        ];

        $("adminRoleBreakdown").innerHTML = roles.map(([label, value]) => {
            const total = Number(data.totalUsers) || 0;
            const count = Number(value) || 0;
            const width = total ? Math.round(count / total * 100) : 0;
            return `
                <div class="admin-role-row">
                    <div class="admin-role-heading"><span>${esc(label)}</span><strong>${count}</strong></div>
                    <div class="admin-role-track"><span style="width:${width}%"></span></div>
                </div>
            `;
        }).join("");
    } catch (error) {
        toast("Unable to load platform overview: " + error.message);
        console.error("Admin overview:", error);
    }
}

let adminUsersCache = [];

async function loadAdminUsers() {
    try {
        adminUsersCache = await api("/admin/users");
        renderAdminUsers();
    } catch (error) {
        $("adminUserRows").innerHTML =
            `<tr><td colspan="4">${esc(error.message)}</td></tr>`;
        toast("Unable to load users: " + error.message);
    }
}

function renderAdminUsers() {
    const search = ($("adminUserSearch")?.value || "").trim().toLowerCase();
    const filtered = adminUsersCache.filter(user =>
        [user.fullName, user.email, user.role]
            .some(value => String(value || "").toLowerCase().includes(search))
    );

    $("adminUserCount").textContent =
        `${filtered.length} of ${adminUsersCache.length} users`;

    $("adminUserRows").innerHTML = filtered.length
        ? filtered.map(user => {
            const currentEmail = String(currentUser?.email || currentUser?.userEmail || "").toLowerCase();
            const isSelf = String(user.email || "").toLowerCase() === currentEmail;
            const active = user.active === true || user.active === 1;
            return `
                <tr>
                    <td>
                        <strong>${esc(user.fullName || "Unnamed user")}</strong>
                        <small class="admin-user-email">${esc(user.email)}</small>
                        ${isSelf ? '<span class="admin-you-tag">YOU</span>' : ""}
                    </td>
                    <td>
                        <select class="admin-role-select" aria-label="Role for ${esc(user.fullName)}"
                                onchange="updateAdminUserRole(${Number(user.id)}, this.value)"
                                ${(!active || isSelf) ? "disabled" : ""}>
                            ${["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"].map(role =>
                                `<option value="${role}" ${user.role === role ? "selected" : ""}>${role.replace("_", " ")}</option>`
                            ).join("")}
                        </select>
                    </td>
                    <td><span class="admin-status ${active ? "is-active" : "is-inactive"}">${active ? "Active" : "Inactive"}</span></td>
                    <td>
                        <button class="mini-btn admin-status-btn"
                                onclick="toggleAdminUserStatus(${Number(user.id)}, ${!active})"
                                ${isSelf ? "disabled title='You cannot deactivate your own account'" : ""}>
                            ${active ? "Deactivate" : "Activate"}
                        </button>
                    </td>
                </tr>
            `;
        }).join("")
        : '<tr><td colspan="4" class="admin-no-results">No matching users found.</td></tr>';
}

async function updateAdminUserRole(id, role) {
    const user = adminUsersCache.find(item => Number(item.id) === Number(id));
    if (!user || user.role === role) return;

    if (!confirm(`Change ${user.fullName || user.email}'s role to ${role.replace("_", " ")}?`)) {
        renderAdminUsers();
        return;
    }

    try {
        await api(`/admin/users/${id}/role`, {
            method: "PUT",
            body: JSON.stringify({ role })
        });
        toast("User role updated.");
        await Promise.all([loadAdminUsers(), loadAdminOverview(), loadAdminAuditLogs()]);
    } catch (error) {
        toast(error.message);
        await loadAdminUsers();
    }
}

async function toggleAdminUserStatus(id, active) {
    const user = adminUsersCache.find(item => Number(item.id) === Number(id));
    if (!user) return;

    const action = active ? "activate" : "deactivate";
    if (!confirm(`Are you sure you want to ${action} ${user.fullName || user.email}?`)) return;

    try {
        await api(`/admin/users/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ active })
        });
        toast(`Account ${active ? "activated" : "deactivated"} successfully.`);
        await Promise.all([loadAdminUsers(), loadAdminOverview(), loadAdminAuditLogs()]);
    } catch (error) {
        toast(error.message);
    }
}

async function loadAdminAuditLogs() {
    try {
        const logs = await api("/admin/audit-logs");
        $("adminAuditRows").innerHTML = logs.length
            ? logs.map(log => `
                <tr>
                    <td>${esc((log.createdAt || "").replace("T", " ").slice(0, 19) || "—")}</td>
                    <td>${esc(log.performedBy || "System")}</td>
                    <td><span class="admin-action-tag">${esc(log.action || "—")}</span></td>
                    <td>${esc(log.entityType || "—")}${log.entityId ? ` #${esc(log.entityId)}` : ""}</td>
                    <td>${esc(log.description || "—")}</td>
                </tr>
            `).join("")
            : '<tr><td colspan="5" class="admin-no-results">No administrative activity recorded yet.</td></tr>';
    } catch (error) {
        $("adminAuditRows").innerHTML =
            `<tr><td colspan="5">${esc(error.message)}</td></tr>`;
        toast("Unable to load audit logs: " + error.message);
    }
}


// =========================================
// DASHBOARD
// =========================================

async function loadDashboard() {

    const [summary, projects] = await Promise.all([

        api("/dashboard/summary"),

        api("/projects")

    ]);


    // Summary cards

    $("employeeCount").textContent = summary.employees;

    $("projectCount").textContent = summary.projects;

    $("taskCount").textContent = summary.tasks;

    $("queryCount").textContent = summary.openQueries;


    // Project overview

    $("overviewList").innerHTML = projects.length

        ? projects.slice(0, 4).map(project => `

            <div class="recommendation">

                <div>

                    <strong>${esc(project.name)}</strong>

                    <small>
                        ${esc(project.manager || "No manager")}
                        ·
                        ${esc(project.status || "PLANNING")}
                    </small>

                </div>

                <span class="score">
                    ${project.progress || 0}%
                </span>

            </div>

        `).join("")

        : `
            <div class="empty-state">
                No projects yet. Add your first project to get started.
            </div>
        `;


    // Workload analytics only for managers

    if (currentUser?.role === "MANAGER") {

        await loadWorkloadAnalytics();

    }

}


// =========================================
// WORKLOAD ANALYTICS
// =========================================

async function loadWorkloadAnalytics() {

    const analyticsSection = $("workloadAnalytics");

    // Avoid null-element errors

    if (!analyticsSection) {
        console.error("workloadAnalytics section is missing in index.html");
        return;
    }

    if (currentUser?.role !== "MANAGER") {
        analyticsSection.classList.add("hidden");
        return;
    }

    analyticsSection.classList.remove("hidden");

    try {

        const data = await api("/dashboard/workload");


        // Summary values

        $("averageWorkload").textContent =
            data.averageWorkload + "%";

        $("overloadedCount").textContent =
            data.overloaded;

        $("balancedCount").textContent =
            data.balanced;

        $("availableCount").textContent =
            data.available;


        // Employee workload comparison

        const employees = [...(data.employees || [])];

        employees.sort((a, b) => b.workload - a.workload);


        $("workloadList").innerHTML = employees.length

            ? employees.map(employee => {

                const workload = Math.min(
                    100,
                    Math.max(0, Number(employee.workload) || 0)
                );

                let category = "Available";
                let color = "green";

                if (workload > 80) {

                    category = "Overloaded";
                    color = "red";

                } else if (workload >= 40) {

                    category = "Balanced";
                    color = "orange";

                }

                return `

                    <div class="workload-item">

                        <div class="workload-info">

                            <div>

                                <strong>
                                    ${esc(employee.name)}
                                </strong>

                                <small>
                                    ${esc(employee.department || "No department")}
                                </small>

                            </div>

                            <strong>
                                ${workload}%
                            </strong>

                        </div>

                        <div class="progress">

                            <span
                                class="${color}"
                                style="width:${workload}%">
                            </span>

                        </div>

                        <small class="workload-category ${color}">
                            ${category}
                        </small>

                    </div>

                `;

            }).join("")

            : `
                <div class="empty-state">
                    No employees available for analytics.
                </div>
            `;

    } catch (error) {

        toast("Unable to load workload analytics: " + error.message);

        console.error("Workload analytics error:", error);

    }

}


// =========================================
// EMPLOYEE MANAGEMENT
// =========================================

async function loadEmployees() {

    try {

        const list = await api("/employees");

        const searchInput = $("employeeSearch");

        const search = searchInput
            ? searchInput.value.toLowerCase()
            : "";

        $("employeeRows").innerHTML = list

            .filter(employee => {

                const searchableText =
                    employee.name +
                    employee.email +
                    (employee.department || "");

                return searchableText.toLowerCase().includes(search);

            })

            .map(employee => `

                <tr>

                    <td>

                        <strong>
                            ${esc(employee.name)}
                        </strong>

                        <br>

                        <small>
                            ${esc(employee.email)}
                        </small>

                    </td>

                    <td>
                        ${esc(employee.department || "-")}
                    </td>

                    <td>
                        ${esc(employee.skills || "-")}
                    </td>

                    <td>

                        <div class="progress">

                            <span style="width:${Math.min(100, employee.workload)}%"></span>

                        </div>

                        <strong>
                            ${employee.workload}%
                        </strong>

                    </td>

                    <td>

                        <span class="pill ${
                            employee.status === "ACTIVE"
                                ? "green"
                                : "orange"
                        }">

                            ${esc(employee.status)}

                        </span>

                    </td>

                    <td>

                        <div class="row-actions">

                            <button
                                class="mini-btn"
                                onclick="editItem('employees',${employee.id})">
                                Edit
                            </button>

                            <button
                                class="mini-btn"
                                onclick="deleteItem('employees',${employee.id})">
                                Delete
                            </button>

                            <button
                                class="mini-btn"
                                onclick="createEmployeeLogin(${employee.id})">
                                Create login
                            </button>

                        </div>

                    </td>

                </tr>

            `).join("")

            || `
                <tr>
                    <td colspan="6">No employees found.</td>
                </tr>
            `;

    } catch (error) {

        toast(error.message);

    }

}


// =========================================
// CREATE EMPLOYEE LOGIN
// =========================================

async function createEmployeeLogin(id) {

    try {

        const employee = await api("/employees/" + id);

        const password = prompt(
            `Set a temporary password for ${employee.name} (minimum 8 characters):`
        );

        if (password === null) return;

        if (password.length < 8) {

            toast("Password must contain at least 8 characters");

            return;

        }

        const result = await api("/auth/create-employee", {

            method: "POST",

            body: JSON.stringify({

                managerEmail: currentUser.email,

                fullName: employee.name,

                email: employee.email,

                password: password

            })

        });

        toast(
            result.message +
            " Share the temporary password securely."
        );

    } catch (error) {

        toast(error.message);

    }

}


// =========================================
// PROJECT MANAGEMENT
// =========================================

async function loadProjects() {

    const list = await api("/projects");

    $("projectCards").innerHTML = list.map(project => `

        <article class="project-card">

            <span class="pill">
                ${esc(project.status || "PLANNING")}
            </span>

            <h3 style="margin-top:14px">
                ${esc(project.name)}
            </h3>

            <p>
                ${esc(project.description || "No description added.")}
            </p>

            <div class="progress">

                <span style="width:${project.progress || 0}%"></span>

            </div>

            <div class="card-foot">

                <span>
                    ${esc(project.manager || "No manager")}
                </span>

                <span>
                    ${project.progress || 0}% complete
                </span>

            </div>

            <div class="row-actions" style="margin-top:15px">

                <button
                    class="mini-btn"
                    onclick="editItem('projects',${project.id})">
                    Edit
                </button>

                <button
                    class="mini-btn"
                    onclick="deleteItem('projects',${project.id})">
                    Delete
                </button>

            </div>

        </article>

    `).join("")

    || `
        <div class="empty-state">
            No projects yet. Create your first project.
        </div>
    `;

}


// =========================================
// LOAD TASKS + KANBAN BOARD
// =========================================

async function loadTasks() {

    let list = await api("/tasks");

    const isEmployee = currentUser?.role === "EMPLOYEE";

    if (isEmployee) {
        list = list.filter(task =>
            (task.assignee || "").trim().toLowerCase() ===
            (currentUser.fullName || "").trim().toLowerCase()
        );
    }

    kanbanTasks = list;

    renderKanbanBoard(list);

    // Keep the existing task table

    $("taskRows").innerHTML = list.map(task => `

        <tr>
            <td>
                <strong>${esc(task.title)}</strong>
                <br>
                <small>${esc(task.description || "")}</small>
            </td>

            <td>${esc(task.projectName || "-")}</td>
            <td>${esc(task.assignee || "-")}</td>

            <td>
                <span class="pill ${
                    task.priority === "HIGH" ? "orange" : ""
                }">
                    ${esc(task.priority)}
                </span>
            </td>

            <td>${esc(task.status)}</td>
            <td>${esc(task.dueDate || "-")}</td>

            <td>
                <div class="row-actions">
                    ${
                        isEmployee
                        ? `
                            <button class="mini-btn"
                                onclick="changeTaskStatus(${task.id},'IN_PROGRESS')">
                                Start
                            </button>

                            <button class="mini-btn"
                                onclick="changeTaskStatus(${task.id},'DONE')">
                                Complete
                            </button>
                        `
                        : `
                            <button class="mini-btn"
                                onclick="editItem('tasks',${task.id})">
                                Edit
                            </button>

                            <button class="mini-btn"
                                onclick="deleteItem('tasks',${task.id})">
                                Delete
                            </button>
                        `
                    }
                </div>
            </td>
        </tr>

    `).join("") || `
        <tr>
            <td colspan="7">
                ${isEmployee
                    ? "No tasks are assigned to you yet."
                    : "No tasks created yet."}
            </td>
        </tr>
    `;
}


// =========================================
// NORMALIZE TASK STATUS
// =========================================

function normalizeTaskStatus(status) {

    const value = String(status || "TODO")
        .trim()
        .toUpperCase()
        .replaceAll(" ", "_");

    if (["DONE", "COMPLETED"].includes(value)) {
        return "DONE";
    }

    if (["IN_PROGRESS", "INPROGRESS"].includes(value)) {
        return "IN_PROGRESS";
    }

    if (value === "REVIEW") {
        return "REVIEW";
    }

    return "TODO";
}


// =========================================
// RENDER KANBAN BOARD
// =========================================

function renderKanbanBoard(tasks) {

    const columns = {
        TODO: $("todoTasks"),
        IN_PROGRESS: $("progressTasks"),
        REVIEW: $("reviewTasks"),
        DONE: $("doneTasks")
    };

    const counts = {
        TODO: $("todoCount"),
        IN_PROGRESS: $("progressCount"),
        REVIEW: $("reviewCount"),
        DONE: $("doneCount")
    };

    const grouped = {
        TODO: [],
        IN_PROGRESS: [],
        REVIEW: [],
        DONE: []
    };

    tasks.forEach(task => {

        const status = normalizeTaskStatus(task.status);

        grouped[status].push(task);

    });

    Object.keys(grouped).forEach(status => {

        counts[status].textContent = grouped[status].length;

        columns[status].innerHTML = grouped[status].map(task => `

            <article
                class="kanban-card"
                draggable="true"
                data-task-id="${task.id}"
            >

                <div class="kanban-card-top">

                    <span class="kanban-priority ${esc(
                        (task.priority || "MEDIUM").toLowerCase()
                    )}">
                        ${esc(task.priority || "MEDIUM")}
                    </span>

                    <span class="kanban-task-id">
                        #${task.id}
                    </span>

                </div>

                <h4>${esc(task.title)}</h4>

                <p>
                    ${esc(task.description || "No description")}
                </p>

                <div class="kanban-card-details">

                    <span>
                        <strong>Project:</strong>
                        ${esc(task.projectName || "-")}
                    </span>

                    <span>
                        <strong>Assigned:</strong>
                        ${esc(task.assignee || "Unassigned")}
                    </span>

                    <span>
                        <strong>Due:</strong>
                        ${esc(task.dueDate || "Not set")}
                    </span>

                </div>

                <div class="kanban-progress">
                    <div>
                        <span>Progress</span>
                        <strong>${Math.min(100, Math.max(0, Number(task.progress) || 0))}%</strong>
                    </div>

                    <div class="progress">
                        <span style="width:${Math.min(
                            100,
                            Math.max(0, Number(task.progress) || 0)
                        )}%"></span>
                    </div>
                </div>

                <small class="drag-hint">
                    Drag to change status
                </small>

            </article>

        `).join("") || `
            <div class="kanban-empty">
                No tasks here
            </div>
        `;

    });

}


// =========================================
// KANBAN DRAG AND DROP
// =========================================

function setupKanbanDragDrop() {

    const board = $("kanbanBoard");

    if (!board || board.dataset.initialized === "true") {
        return;
    }

    board.dataset.initialized = "true";

    // Start dragging a task

    board.addEventListener("dragstart", event => {

        const card = event.target.closest(".kanban-card");

        if (!card) return;

        draggedTaskId = Number(card.dataset.taskId);

        event.dataTransfer.setData(
            "text/plain",
            String(draggedTaskId)
        );

        event.dataTransfer.effectAllowed = "move";

        card.classList.add("dragging");

    });


    // Finish dragging

    board.addEventListener("dragend", event => {

        const card = event.target.closest(".kanban-card");

        if (card) {
            card.classList.remove("dragging");
        }

        document.querySelectorAll(".kanban-column").forEach(column => {
            column.classList.remove("drag-over");
        });

        draggedTaskId = null;

    });


    // Allow dropping into columns

    board.addEventListener("dragover", event => {

        const column = event.target.closest(".kanban-column");

        if (!column) return;

        event.preventDefault();

        event.dataTransfer.dropEffect = "move";

        document.querySelectorAll(".kanban-column").forEach(item => {
            item.classList.remove("drag-over");
        });

        column.classList.add("drag-over");

    });


    // Drop task into another column

    board.addEventListener("drop", async event => {

        const column = event.target.closest(".kanban-column");

        if (!column) return;

        event.preventDefault();

        column.classList.remove("drag-over");

        const taskId = Number(
            event.dataTransfer.getData("text/plain") ||
            draggedTaskId
        );

        const newStatus = column.dataset.status;

        if (!taskId || !newStatus) return;

        const task = kanbanTasks.find(
            item => Number(item.id) === taskId
        );

        if (!task) return;

        if (normalizeTaskStatus(task.status) === newStatus) {
            return;
        }

        await changeTaskStatus(taskId, newStatus);

    });

}


// =========================================
// UPDATE TASK STATUS
// =========================================

async function changeTaskStatus(id, status) {
    try {
        const task = await api("/tasks/" + id);
        const normalizedStatus = normalizeTaskStatus(status);

        // Keep the task progress aligned with its Kanban stage.
        // Manual edits to the Progress (%) field remain supported between moves.
        const stageProgress = {
            TODO: 0,
            IN_PROGRESS: 50,
            REVIEW: 80,
            DONE: 100
        };

        task.status = normalizedStatus;
        task.progress = stageProgress[normalizedStatus] ?? 0;

        const saved = await api("/tasks/" + id, {
            method: "PUT",
            body: JSON.stringify(task)
        });

        toast("Task moved to " + status.replace("_", " "));
        await loadTasks();

        if (currentUser?.role === "MANAGER") {
            await loadEmployees();
            await loadWorkloadAnalytics();
        }
    } catch (error) {
        toast("Unable to update task: " + error.message);
        console.error("Task status update:", error);
        await loadTasks().catch(console.error);
    }
}




// =========================================
// HR / SALARY QUERIES
// =========================================

async function loadQueries() {
    const list = await api("/queries");
    const isManager = currentUser?.role === "MANAGER";
    $("addQueryBtn").classList.remove("hidden");

    $("queryRows").innerHTML = list.map(query => `
        <tr>
            ${isManager ? `<td>${esc(query.employeeName)}</td>` : ""}
            <td>${esc(query.category)}</td>
            <td>
                <strong>${esc(query.subject)}</strong>
                ${query.description ? `<small class="query-description">${esc(query.description)}</small>` : ""}
                ${query.response ? `<small class="query-response"><b>HR response:</b> ${esc(query.response)}</small>` : ""}
            </td>
            <td>${esc(query.createdAt?.slice(0, 10) || "-")}</td>
            <td><span class="pill ${query.status === "RESOLVED" ? "green" : "orange"}">${esc(query.status)}</span></td>
            ${isManager ? `<td><div class="row-actions">
                <button class="mini-btn" onclick="editItem('queries',${query.id})">Update</button>
                <button class="mini-btn" onclick="deleteItem('queries',${query.id})">Delete</button>
            </div></td>` : ""}
        </tr>
    `).join("") || `<tr><td colspan="${isManager ? 6 : 4}">No queries submitted yet.</td></tr>`;

    const header = document.querySelector("#queriesPage thead tr");
    if (header) header.innerHTML = isManager
        ? "<th>EMPLOYEE</th><th>CATEGORY</th><th>SUBJECT / DETAILS</th><th>DATE</th><th>STATUS</th><th></th>"
        : "<th>CATEGORY</th><th>SUBJECT / DETAILS</th><th>DATE</th><th>STATUS</th>";
}


// =========================================
// FORM CONFIGURATION
// =========================================

const configs = {

    employees: {

        title: "Employee",

        path: "/employees",

        fields: [

            ["name", "Full name", "text", true],

            ["email", "Email", "email", true],

            ["department", "Department"],

            ["designation", "Designation"],

            ["skills", "Skills (comma-separated)", "text"],

            ["experienceYears", "Experience (years)", "number"],

            ["workload", "Current workload (%)", "number"],

            [
                "status",
                "Status",
                "select",
                false,
                ["ACTIVE", "INACTIVE"]
            ]

        ]

    },


    projects: {

        title: "Project",

        path: "/projects",

        fields: [

            ["name", "Project name", "text", true],

            ["description", "Description", "textarea"],

            ["manager", "Project manager"],

            ["team", "Assigned employee", "employeeSelect", true],

            ["startDate", "Start date", "date"],

            ["dueDate", "Due date", "date"],

            ["progress", "Progress (%)", "number"],

            [
                "status",
                "Status",
                "select",
                false,
                ["PLANNING", "IN_PROGRESS", "COMPLETED", "ON_HOLD"]
            ]

        ]

    },


    tasks: {

        title: "Task",

        path: "/tasks",

        fields: [

            ["title", "Task title", "text", true],

            ["description", "Description", "textarea"],

            ["projectName", "Project name"],

            ["assignee", "Assignee", "taskEmployeeSelect", true],

            ["requiredSkills", "Required skills"],

            [
                "priority",
                "Priority",
                "select",
                false,
                ["LOW", "MEDIUM", "HIGH"]
            ],

            [
                "status",
                "Status",
                "select",
                false,
                ["TODO", "IN_PROGRESS", "REVIEW", "DONE"]
            ],

            ["dueDate", "Due date", "date"],

            ["progress", "Progress (%)", "number"]

        ]

    },


    queries: {

        title: "HR / Salary query",

        path: "/queries",

        fields: [

            ["employeeName", "Employee name", "text", true],

            [
                "category",
                "Category",
                "select",
                false,
                ["Salary", "Leave", "Benefits", "Other"]
            ],

            ["subject", "Subject", "text", true],

            ["description", "Description", "textarea"],

            [
                "status",
                "Status",
                "select",
                false,
                ["OPEN", "IN_PROGRESS", "RESOLVED"]
            ],

            ["response", "HR response", "textarea"]

        ]

    }

};


// =========================================
// OPEN ADD / EDIT MODAL
// =========================================

async function openModal(type, item = null) {

    editing = {
        type: type,
        id: item?.id || null
    };

    const config = configs[type];

    $("modalTitle").textContent =
        (item ? "Edit " : "Add ") + config.title;


    let fields = config.fields;
    if (type === "queries" && currentUser?.role === "EMPLOYEE") {
        fields = fields.filter(([key]) => !["employeeName", "status", "response"].includes(key));
    }
    const preparedFields = (type === "projects" || type === "tasks") ? await Promise.all(fields.map(async field => {
        if (field[2] !== "employeeSelect" && field[2] !== "taskEmployeeSelect") return field;
        const employees = await api("/projects/assignees");
        return [...field, [], employees];
    })) : fields;

    $("formFields").innerHTML = preparedFields.map(([
        key, label, kind = "text", required = false, options = [], employees = []
    ]) => {

        const value = item?.[key] ??
            (
                key === "workload" ||
                key === "progress" ||
                key === "experienceYears"
                    ? 0
                    : ""
            );

        let control;


        if (kind === "employeeSelect" || kind === "taskEmployeeSelect") {
            const isTaskAssignee = kind === "taskEmployeeSelect";
            control = `
                <select name="${key}" id="${isTaskAssignee ? "taskAssigneeSelect" : ""}" ${required ? "required" : ""}>
                    <option value="">Select an available employee</option>
                    ${employees.map(employee => {
                        const unavailable = isTaskAssignee && Number(employee.workload) >= 70 && employee.name !== value;
                        return `
                        <option value="${esc(employee.name)}" ${employee.name === value ? "selected" : ""} ${unavailable ? "disabled" : ""}>
                            ${esc(employee.name)} · ${esc(employee.department || "No department")} · ${employee.workload}% workload${unavailable ? " · At capacity" : ""}
                        </option>`;
                    }).join("")}
                </select>
                ${isTaskAssignee ? `<button type="button" class="outline smart-assign-btn" onclick="smartAssignTask()">✨ Smart assign</button><small id="smartAssignHint" class="field-hint">Suggests an active employee below 70% workload with all required skills.</small>` : ""}
            `;
        } else if (kind === "textarea") {

            control = `

                <textarea
                    name="${key}"
                    rows="3"
                    ${required ? "required" : ""}
                >${esc(value)}</textarea>

            `;

        } else if (kind === "select") {

            control = `

                <select name="${key}">

                    ${options.map(option => `

                        <option
                            value="${option}"
                            ${option === value ? "selected" : ""}
                        >
                            ${option}
                        </option>

                    `).join("")}

                </select>

            `;

        } else {

            control = `

                <input
                    name="${key}"
                    type="${kind}"
                    value="${esc(value)}"
                    ${required ? "required" : ""}
                    ${kind === "number" ? 'min="0"' : ""}
                    ${key === "workload" || key === "progress" ? 'max="100"' : ""}
                >

            `;

        }

        return `

            <div class="field ${
                kind === "textarea" ? "full-field" : ""
            }">

                <label>${label}</label>

                ${control}

            </div>

        `;

    }).join("");


    $("modalMessage").textContent = "";

    $("modal").classList.remove("hidden");

}


// Smart task assignment: choose a fully skill-matched active employee below 70% workload.
async function smartAssignTask() {
    const select = $("taskAssigneeSelect");
    const skills = document.querySelector('[name="requiredSkills"]')?.value || "";
    const hint = $("smartAssignHint");
    if (!select) return;
    try {
        const suggestions = await api("/recommendations/smart?skills=" + encodeURIComponent(skills) + "&maxWorkload=70");
        if (!suggestions.length) {
            if (hint) hint.textContent = "No eligible employee matches all required skills below 70% workload. Update the required skills or workload, or choose an available employee manually.";
            toast("No suitable employee found");
            return;
        }
        const best = suggestions[0];
        select.value = best.name;
        if (hint) hint.textContent = `Suggested: ${best.name} · ${best.workload}% workload · ${best.reason}`;
        toast("Smart assignment suggested: " + best.name);
    } catch (error) {
        if (hint) hint.textContent = error.message;
        toast("Smart assignment failed: " + error.message);
    }
}

// =========================================
// CLOSE MODAL
// =========================================

function closeModal() {

    $("modal").classList.add("hidden");

    editing = null;

}


// =========================================
// EDIT ITEM
// =========================================

async function editItem(type, id) {

    try {

        const item = await api(configs[type].path + "/" + id);

        openModal(type, item);

    } catch (error) {

        toast(error.message);

    }

}


// =========================================
// DELETE ITEM
// =========================================

async function deleteItem(type, id) {

    if (!confirm("Delete this record?")) return;

    try {

        await api(configs[type].path + "/" + id, {

            method: "DELETE"

        });

        toast("Record deleted");

        await loadPage(activePage);

    } catch (error) {

        toast(error.message);

    }

}


// =========================================
// SAVE FORM DATA
// =========================================

async function saveItem(event) {

    event.preventDefault();

    if (!editing) return;

    const data = Object.fromEntries(
        new FormData(event.target).entries()
    );


    // Convert numeric fields

    for (const key of [
        "workload",
        "progress",
        "experienceYears"
    ]) {

        if (data[key] !== undefined) {

            data[key] = Number(data[key] || 0);

        }

    }


    const savedType = editing.type;

    try {

        await api(

            configs[savedType].path +
            (editing.id ? "/" + editing.id : ""),

            {

                method: editing.id ? "PUT" : "POST",

                body: JSON.stringify(data)

            }

        );

        closeModal();

        toast("Saved successfully");

        await loadPage(activePage);


        // Refresh workload data after task changes

        if (savedType === "tasks") {

            if (activePage !== "dashboard") {
                await loadEmployees();
            }

            if (currentUser?.role === "MANAGER") {
                await loadWorkloadAnalytics();
            }

        }

    } catch (error) {

        $("modalMessage").textContent = error.message;

    }

}


// =========================================
// NOTIFICATIONS
// =========================================

let notificationItems = [];

function notificationIcon(type) {
    const icons = {
        QUERY: "✉", QUERY_RESPONSE: "✉", QUERY_STATUS: "✉",
        TASK: "☑", TASK_UPDATED: "✎", TASK_REASSIGNED: "↔",
        TASK_STATUS: "↻", TASK_PROGRESS: "▰", TASK_COMPLETED: "✓", TASK_REMOVED: "−",
        DEADLINE: "◷", TASK_OVERDUE: "⚠",
        PROJECT: "▣", PROJECT_UPDATED: "✎", PROJECT_STATUS: "↻",
        PROJECT_PROGRESS: "▰", PROJECT_COMPLETED: "✓", PROJECT_REMOVED: "−",
        PROJECT_DEADLINE: "◷", PROJECT_OVERDUE: "⚠",
        WORKLOAD_HIGH: "⚖", WORKLOAD_CRITICAL: "⚠", WORKLOAD_NORMAL: "✓",
        EMPLOYEE_WELCOME: "★", EMPLOYEE_STATUS: "♙"
    };
    return icons[type] || "♢";
}

async function loadNotifications() {
    if (!currentUser) return;
    try {
        const result = await api("/notifications");
        notificationItems = result.items || [];
        const count = Number(result.unreadCount || 0);
        const badge = $("notificationCount");
        badge.textContent = count > 99 ? "99+" : String(count);
        badge.classList.toggle("hidden", count === 0);
        $("notificationList").innerHTML = notificationItems.length
            ? notificationItems.map(item => `
                <button class="notification-item ${item.read ? "" : "unread"}"
                        type="button" onclick="openNotification(${item.id})">
                    <span class="notification-item-icon">${notificationIcon(item.type)}</span>
                    <span class="notification-item-copy">
                        <strong>${esc(item.title)}</strong>
                        <small>${esc(item.message)}</small>
                        <small class="notification-time">${esc((item.createdAt || "").replace("T", " ").slice(0, 16))}</small>
                    </span>
                    ${item.read ? "" : '<i class="notification-unread-dot"></i>'}
                </button>
            `).join("")
            : '<p class="notification-empty">No notifications yet.</p>';
    } catch (error) {
        console.warn("Could not load notifications:", error.message);
    }
}

async function openNotification(id) {
    const item = notificationItems.find(n => Number(n.id) === Number(id));
    try {
        if (item && !item.read) await api(`/notifications/${id}/read`, {method:"PUT"});
        $("notificationPanel").classList.add("hidden");
        if (item?.targetPage && $(item.targetPage + "Page")) showPage(item.targetPage);
        await loadNotifications();
    } catch (error) { toast(error.message); }
}

async function markAllNotificationsRead() {
    try {
        await api("/notifications/read-all", {method:"PUT"});
        await loadNotifications();
    } catch (error) { toast(error.message); }
}


// =========================================
// AUTHENTICATION MODE

// =========================================

function setAuthMode(mode) {

    authMode = mode;

    document.querySelectorAll(".tab").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.auth === mode
        );

    });

    $("nameField").classList.toggle(
        "hidden",
        mode === "login"
    );

    $("authSubmit").textContent =
        mode === "login" ? "Sign in" : "Create account";

    $("authMessage").textContent = "";

}


// =========================================
// LOGIN / REGISTER
// =========================================

async function authSubmit(event) {

    event.preventDefault();

    const form = Object.fromEntries(
        new FormData(event.target).entries()
    );

    try {

        const result = await api("/auth/" + authMode, {

            method: "POST",

            body: JSON.stringify(form)

        });


        if (authMode === "register") {

            toast(result.message || "Account created successfully");

            event.target.reset();

            setAuthMode("login");

        } else {

            currentUser = result;

            localStorage.setItem(
                "collabspaceUser",
                JSON.stringify(result)
            );

            enterApp();

        }

    } catch (error) {

        $("authMessage").textContent = error.message;

    }

}


// =========================================
// ENTER APPLICATION
// =========================================

function enterApp() {

    if (!currentUser) return;


    // Hide authentication

    $("authView").classList.add("hidden");

    $("contentView").classList.remove("hidden");


    // User avatar

    $("userAvatar").textContent =
        (currentUser.fullName || "U")
            .slice(0, 1)
            .toUpperCase();


    $("logoutBtn").classList.remove("hidden");


    // Navigation permissions

    document.querySelectorAll(".nav-link").forEach(button => {
        const page = button.dataset.page;
        let hidden = false;

        if (currentUser.role === "EMPLOYEE") {
            hidden = !["dashboard", "tasks", "queries"].includes(page);
        } else if (currentUser.role === "SUPER_ADMIN") {
            hidden = !["super-admin", "admin-users", "admin-audit", "team-health"].includes(page);
        } else {
            hidden = button.classList.contains("admin-nav");
        }

        button.classList.toggle("hidden", hidden);
    });


    // Manager-only buttons

    $("addTaskBtn").classList.toggle(
        "hidden",
        currentUser.role === "EMPLOYEE"
    );

    $("addEmployeeBtn").classList.toggle(
        "hidden",
        currentUser.role === "EMPLOYEE"
    );


    // Manager-only workload analytics

    const analytics = $("workloadAnalytics");

    if (analytics) {

        analytics.classList.toggle(
            "hidden",
            currentUser.role !== "MANAGER"
        );

    }


    showPage(currentUser.role === "SUPER_ADMIN" ? "super-admin" : "dashboard");
    loadNotifications();

}


// =========================================
// SIGN OUT
// =========================================

async function signOut() {

    try {

        await api("/auth/logout", {
            method: "POST"
        });

    } catch (error) {

        console.warn("Server logout:", error.message);

    }

    currentUser = null;
    document.querySelector(".app-shell").classList.add("auth-mode");

    localStorage.removeItem("collabspaceUser");

    $("contentView").classList.add("hidden");

    $("authView").classList.remove("hidden");

    $("logoutBtn").classList.add("hidden");

    $("authForm").reset();

    setAuthMode("login");

}


// =========================================
// RESTORE EXISTING SESSION
// =========================================

async function restoreSession() {

    try {

        const user = await api("/auth/me");

        if (user && user.role) {

            currentUser = user;

            localStorage.setItem(
                "collabspaceUser",
                JSON.stringify(user)
            );

            enterApp();

            return;

        }

    } catch (error) {

        console.log("No active session:", error.message);

    }


    currentUser = null;

    localStorage.removeItem("collabspaceUser");
    document.querySelector(".app-shell").classList.add("auth-mode");

    $("contentView").classList.add("hidden");

    $("authView").classList.remove("hidden");

    $("logoutBtn").classList.add("hidden");

}


// =========================================
// API CONNECTION STATUS
// =========================================

async function checkApi() {

    try {

        await api("/health");

        $("apiState").textContent = "● API connected";

        $("apiState").style.color = "#32a579";

    } catch (error) {

        $("apiState").textContent = "● API offline";

        $("apiState").style.color = "#c56b6b";

    }

}


// =========================================
// SKILL-BASED RECOMMENDATIONS
// =========================================

async function findRecommendations() {

    const skills = $("skillInput").value.trim();

    if (!skills) {

        toast("Please enter the required skills.");

        return;

    }

    try {

        const list = await api(
            "/recommendations?skills=" +
            encodeURIComponent(skills)
        );

        recommendedEmployees = list;


        $("recommendationResults").innerHTML = list.map(
            (recommendation, index) => `

                <div class="recommendation">

                    <div>

                        <strong>
                            ${esc(recommendation.employee.name)}
                        </strong>

                        <small>

                            ${esc(
                                recommendation.employee.designation ||
                                "Employee"
                            )}

                            ·

                            ${esc(
                                recommendation.reason ||
                                "Available for assignment"
                            )}

                        </small>

                    </div>


                    <span class="score">
                        ${recommendation.recommendationScore}%
                    </span>


                    <button
                        class="mini-btn"
                        onclick="assignRecommendedEmployee(${index})"
                    >
                        Assign Task
                    </button>

                </div>

            `

        ).join("")

        || `

            <div class="empty-state">
                No employees found. Add employees first.
            </div>

        `;

    } catch (error) {

        toast(error.message);

    }

}


// =========================================
// ASSIGN RECOMMENDED EMPLOYEE
// =========================================

function assignRecommendedEmployee(index) {

    const recommendation = recommendedEmployees[index];

    if (!recommendation) {

        toast("Employee recommendation not found.");

        return;

    }

    const employeeName = recommendation.employee.name;

    const requiredSkills = $("skillInput").value.trim();


    openModal("tasks", {

        assignee: employeeName,

        requiredSkills: requiredSkills

    });

    toast("Employee selected: " + employeeName);

}


// =========================================
// EVENT LISTENERS
// =========================================

// Sidebar navigation

document.querySelectorAll(".nav-link").forEach(button => {

    button.addEventListener("click", () => {

        showPage(button.dataset.page);

    });

});


// Dashboard navigation buttons

document.querySelectorAll("[data-goto]").forEach(button => {

    button.addEventListener("click", () => {

        showPage(button.dataset.goto);

    });

});


// Authentication tabs

document.querySelectorAll(".tab").forEach(button => {

    button.addEventListener("click", () => {

        setAuthMode(button.dataset.auth);

    });

});


// Authentication form

$("authForm").addEventListener("submit", authSubmit);


// Data form

$("dataForm").addEventListener("submit", saveItem);


// Add buttons

$("addEmployeeBtn").onclick = () => openModal("employees");

$("addProjectBtn").onclick = () => openModal("projects");

$("addTaskBtn").onclick = () => openModal("tasks");

$("addQueryBtn").onclick = () => openModal("queries");


// Modal buttons

$("closeModal").onclick = closeModal;

$("cancelModal").onclick = closeModal;


// Notifications
$("notificationBell").onclick = async () => {
    $("notificationPanel").classList.toggle("hidden");
    if (!$("notificationPanel").classList.contains("hidden")) await loadNotifications();
};
$("markAllNotifications").onclick = markAllNotificationsRead;
document.addEventListener("click", event => {
    if (!event.target.closest(".notification-wrap")) $("notificationPanel")?.classList.add("hidden");
});

// Logout

$("logoutBtn").onclick = signOut;


// Employee search

$("employeeSearch").addEventListener("input", loadEmployees);

$("adminUserSearch")?.addEventListener("input", renderAdminUsers);


// Recommendations

$("recommendBtn").onclick = findRecommendations;


// Current date

$("todayDate").textContent = new Date().toLocaleDateString(
    undefined,
    {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    }
);

// =========================================
// APPLICATION STARTUP
// =========================================

setupKanbanDragDrop();

checkApi();

restoreSession();
setInterval(() => { if (currentUser) loadNotifications(); }, 45000);
