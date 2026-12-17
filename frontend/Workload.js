
const WORKLOAD_API = "http://localhost:8080/api/recommendations/workload";

async function getWorkloadRecommendations() {
    const skills = document.getElementById("requiredSkills").value.trim();
    const results = document.getElementById("workloadResults");

    results.innerHTML = "<p>Finding suitable employees...</p>";

    try {
        const response = await fetch(
            `${WORKLOAD_API}?skills=${encodeURIComponent(skills)}`,
            {
                method: "GET",
                credentials: "include"
            }
        );

        if (!response.ok) {
            throw new Error(
                response.status === 401
                    ? "Please sign in again."
                    : response.status === 403
                    ? "Manager access required."
                    : "Unable to load recommendations."
            );
        }

        const employees = await response.json();

        if (!employees.length) {
            results.innerHTML = "<p>No employees found.</p>";
            return;
        }

        results.innerHTML = employees.map((employee, index) => `
            <div class="recommendation-card">
                <h3>${index + 1}. ${escapeWorkload(employee.employeeName)}</h3>

                <p><strong>Skills:</strong>
                    ${escapeWorkload(employee.skills || "Not specified")}
                </p>

                <p><strong>Current Workload:</strong>
                    ${employee.currentWorkload}%
                </p>

                <p><strong>Available Capacity:</strong>
                    ${employee.availableCapacity}%
                </p>

                <p><strong>Matching Skills:</strong>
                    ${escapeWorkload(employee.matchingSkills.join(", ") || "None")}
                </p>

                <p><strong>Missing Skills:</strong>
                    ${escapeWorkload(employee.missingSkills.join(", ") || "None")}
                </p>

                <p class="recommendation-score">
                    Recommendation Score: ${employee.recommendationScore}%
                </p>

                <button onclick="copyRecommendedEmployee('${encodeURIComponent(employee.employeeName)}')">
                    Copy Employee Name
                </button>
            </div>
        `).join("");

    } catch (error) {
        results.innerHTML = `<p>${escapeWorkload(error.message)}</p>`;
    }
}

function copyRecommendedEmployee(encodedName) {
    const name = decodeURIComponent(encodedName);
    navigator.clipboard.writeText(name)
        .then(() => alert("Employee name copied: " + name))
        .catch(() => alert("Could not copy employee name."));
}

function escapeWorkload(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}
