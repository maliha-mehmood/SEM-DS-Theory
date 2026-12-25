(function () {
    'use strict';

    const { PROPOSAL_DATA, VALID_BLOOD_GROUPS, COMPATIBILITY_MAP, BloodBankService } = window.BDMS;

    const service = new BloodBankService();
    const restored = service.restoreFromStorage();

    const VIEW_META = {
        cover: {
            title: 'Overview',
            subtitle: 'Blood donor management portal'
        },
        dashboard: {
            title: 'System Dashboard',
            subtitle: 'Overview of registered donors, blood-group HashMap inventory, and FIFO queue'
        },
        donors: {
            title: 'Donor Management',
            subtitle: 'Register new donors, search records, and update donor blood groups'
        },
        requests: {
            title: 'Blood Requests Queue (FIFO)',
            subtitle: 'Enqueue recipient requests and process oldest requests in arrival order'
        },
        admin: {
            title: 'Admin Donation Fulfillment',
            subtitle: 'Verify blood group compatibility, units needed, and screening checks to complete donation'
        },
        search: {
            title: 'Blood Group & Compatibility',
            subtitle: 'O(1) HashMap bucket lookup and preliminary ABO/Rh red-cell matching'
        },
        chart: {
            title: 'Worldwide Blood Compatibility Chart',
            subtitle: 'Standard ABO / Rh donor and recipient matching reference'
        },
        donations: {
            title: 'Donation History',
            subtitle: 'Log direct donations and review completed donation records'
        },
        inspector: {
            title: 'Data Structures Inspector',
            subtitle: 'Live internal state of ArrayList, HashMap, and FIFO Queue'
        }
    };

    let currentView = 'cover';

    // -------------------- HELPERS --------------------

    function escapeHtml(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function todayIso() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('toast-hide');
            setTimeout(() => toast.remove(), 250);
        }, 3200);
    }

    function setFormError(elementId, message) {
        const el = document.getElementById(elementId);
        if (!el) return;
        if (!message) {
            el.textContent = '';
            el.hidden = true;
        } else {
            el.textContent = message;
            el.hidden = false;
        }
    }

    function bloodBadge(group) {
        return `<span class="blood-badge">${escapeHtml(group)}</span>`;
    }

    function checkStatusIcon(passed) {
        if (passed) {
            return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
        }
        return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    }

    function setSidebarOpen(open) {
        document.getElementById('sidebar').classList.toggle('open', open);
        document.getElementById('sidebar-backdrop').hidden = !open;
    }

    function switchView(viewName) {
        if (!VIEW_META[viewName]) return;
        currentView = viewName;

        document.querySelectorAll('.view').forEach((sec) => {
            const isTarget = sec.id === `view-${viewName}`;
            sec.classList.toggle('active', isTarget);
            sec.hidden = !isTarget;
        });

        document.querySelectorAll('.nav-item').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.view === viewName);
        });

        document.getElementById('page-title').textContent = VIEW_META[viewName].title;
        document.getElementById('page-subtitle').textContent = VIEW_META[viewName].subtitle;

        setSidebarOpen(false);
        renderAll();
    }

    // -------------------- OVERVIEW --------------------

    function renderCoverPage() {
        const container = document.getElementById('cover-container');
        const { institution, meta, coreStructures } = PROPOSAL_DATA;

        const teamRows = meta.teamMembers.map(member => `
            <li>
                <span class="initials" aria-hidden="true">${escapeHtml(member.name.split(' ').map(part => part[0]).join(''))}</span>
                <strong>${escapeHtml(member.name)}</strong>
                <span class="roll">${escapeHtml(member.rollNumber)}</span>
            </li>
        `).join('');

        const icons = {
            donors: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 8v7m-3.5-3.5h7',
            requests: 'M12 2C9 7 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 15 7 12 2Z M12 11v7m-3.5-3.5h7',
            admin: 'M9 5H5v17h14V5h-4M9 3h6v4H9z M8.5 14l2.5 2.5 5-5',
            ArrayList: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h1m-1 10h1',
            HashMap: 'M4 8h16M4 16h16M10 3 7 21M17 3l-3 18',
            'Queue (FIFO)': 'M3 5h12M3 10h12M3 15h7M12 18h10m-4-4 4 4-4 4'
        };
        const icon = key => `<svg class="feature-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="${icons[key]}"/></svg>`;
        const actions = [
            ['donors', 'Register Donor', 'Add a donor profile'],
            ['requests', 'Add Request', 'Queue a blood request'],
            ['admin', 'Admin Fulfillment', 'Review and fulfill requests']
        ].map(([view, title, hint]) => `
            <button type="button" class="shortcut" data-goto="${view}">
                ${icon(view)}<span>${title}<small>${hint}</small></span>
            </button>
        `).join('');
        const structures = coreStructures.map(ds => `
            <li>${icon(ds.name)}
                <div><strong>${escapeHtml(ds.name)}</strong>
                    <small>${escapeHtml(ds.role)}</small>
                    <p>${escapeHtml(ds.usage)}</p>
                </div>
            </li>
        `).join('');

        container.innerHTML = `
            <article class="welcome">
                <div>
                    <div class="course">${escapeHtml(institution.course)} · ${escapeHtml(meta.sectionBatch)}</div>
                    <h2><span>Blood Donor</span> Management System</h2>
                    <p>Manage donors, match blood groups, and track donations in one place.</p>
                    <button type="button" class="btn btn-primary" data-goto="dashboard">Open Dashboard <span aria-hidden="true">→</span></button>
                </div>
                <img src="assets/donation.svg" alt="">
            </article>
            <nav class="shortcuts" aria-label="Quick actions">${actions}</nav>
            <div class="two-col-grid cover-lower-grid">
                <section class="card">
                    <div class="card-header">
                        <h3>Project Team</h3>
                        <span class="badge badge-subtle">${meta.teamMembers.length} Members</span>
                    </div>
                    <ul class="members">${teamRows}</ul>
                </section>
                <section class="card">
                    <div class="card-header">
                        <h3>Core Data Structures</h3>
                        <button type="button" class="btn btn-link btn-sm" data-goto="inspector">Live Inspector →</button>
                    </div>
                    <ul class="structures">${structures}</ul>
                </section>
            </div>
            <footer class="institution">
                <img src="logo.png" alt="${escapeHtml(institution.university)}">
                <div>${escapeHtml(institution.department)}<br>${escapeHtml(institution.faculty)}</div>
            </footer>
        `;
    }

    // -------------------- TOPBAR & BADGES --------------------

    function renderGlobalStats() {
        const stats = service.getStats();
        document.getElementById('top-donors-count').textContent = stats.totalDonors;
        document.getElementById('top-queue-count').textContent = stats.pendingRequests;
        document.getElementById('top-donations-count').textContent = stats.totalDonations;

        document.getElementById('nav-donor-count').textContent = stats.totalDonors;
        document.getElementById('nav-queue-count').textContent = stats.pendingRequests;
        document.getElementById('nav-donation-count').textContent = stats.totalDonations;
        document.getElementById('mobile-queue-pill').textContent = `${stats.pendingRequests} Queue`;
    }

    // -------------------- DASHBOARD --------------------

    function renderDashboard() {
        const stats = service.getStats();
        const counts = service.getBloodGroupCounts();

        document.getElementById('dashboard-kpis').innerHTML = `
            <div class="kpi-card">
                <span class="kpi-label">Registered Donors</span>
                <strong class="kpi-value">${stats.totalDonors}</strong>
                <span class="kpi-foot"><code>ArrayList&lt;Donor&gt;</code></span>
            </div>
            <div class="kpi-card">
                <span class="kpi-label">Pending Requests</span>
                <strong class="kpi-value">${stats.pendingRequests}</strong>
                <span class="kpi-foot">FIFO <code>Queue</code></span>
            </div>
            <div class="kpi-card">
                <span class="kpi-label">Completed Donations</span>
                <strong class="kpi-value">${stats.totalDonations}</strong>
                <span class="kpi-foot">${stats.totalUnitsDonated} units total</span>
            </div>
            <div class="kpi-card">
                <span class="kpi-label">Active Blood Groups</span>
                <strong class="kpi-value">${stats.activeBloodGroups} / 8</strong>
                <span class="kpi-foot"><code>HashMap</code> buckets</span>
            </div>
        `;

        const largestGroup = Math.max(1, ...Object.values(counts));
        document.getElementById('dashboard-blood-grid').innerHTML = VALID_BLOOD_GROUPS.map((group) => `
            <button type="button" class="blood-tile" data-quick-group="${escapeHtml(group)}">
                <span class="group-chart" aria-hidden="true" style="--fill: ${100 * counts[group] / largestGroup}%"></span>
                <span class="blood-tile-type">${escapeHtml(group)}</span>
                <strong class="blood-tile-count">${counts[group]}</strong>
                <span class="blood-tile-label">${counts[group] === 1 ? 'Donor' : 'Donors'}</span>
            </button>
        `).join('');

        const peeked = service.peekNextRequest();
        const nextReqEl = document.getElementById('dashboard-next-request');
        if (!peeked) {
            nextReqEl.innerHTML = `<p class="empty-state">No blood requests waiting in the FIFO queue.</p>`;
        } else {
            const { request, compatibleDonors } = peeked;
            nextReqEl.innerHTML = `
                <div class="queue-preview">
                    <div class="queue-preview-top">
                        <span class="badge badge-crimson">HEAD · Request #${request.requestId}</span>
                        ${bloodBadge(request.bloodGroup)}
                    </div>
                    <p><strong>${escapeHtml(request.patientName)}</strong> · ${escapeHtml(request.hospital)}</p>
                    <p class="muted">Remaining Units: <strong>${request.remainingUnits} / ${request.units}</strong> · Compatible Donors: <strong>${compatibleDonors.length}</strong></p>
                </div>
            `;
        }

        const donations = service.getDonationRecords().slice(-4).reverse();
        const recentEl = document.getElementById('dashboard-recent-donations');
        if (donations.length === 0) {
            recentEl.innerHTML = `<p class="empty-state">No donation records logged yet.</p>`;
        } else {
            recentEl.innerHTML = `
                <ul class="compact-list">
                    ${donations.map((rec) => `
                        <li>
                            <div class="compact-list-main">
                                <div class="compact-title-row">
                                    <strong>${escapeHtml(rec.donorName)}</strong>
                                    ${bloodBadge(rec.bloodGroup)}
                                </div>
                                <div class="muted">${escapeHtml(rec.donationDate)} — ${escapeHtml(rec.notes)}</div>
                            </div>
                            <span class="badge badge-subtle">${rec.units} unit${rec.units > 1 ? 's' : ''}</span>
                        </li>
                    `).join('')}
                </ul>
            `;
        }
    }

    // -------------------- DONORS VIEW --------------------

    function renderDonorsTable() {
        const filter = (document.getElementById('donor-filter-input').value || '').trim().toLowerCase();
        const allDonors = service.getAllDonors();
        const filtered = allDonors.filter((d) => {
            if (!filter) return true;
            return (
                String(d.id).includes(filter) ||
                d.name.toLowerCase().includes(filter) ||
                d.contactNumber.toLowerCase().includes(filter) ||
                d.bloodGroup.toLowerCase().includes(filter)
            );
        });

        document.getElementById('donors-table-summary').textContent =
            `Showing ${filtered.length} of ${allDonors.length} registered donor${allDonors.length === 1 ? '' : 's'}`;

        const tbody = document.getElementById('donors-table-body');
        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">No matching donors found. Register a donor or load sample data.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((d) => `
            <tr>
                <td><code>#${d.id}</code></td>
                <td><strong>${escapeHtml(d.name)}</strong></td>
                <td>${d.age}</td>
                <td>${escapeHtml(d.contactNumber)}</td>
                <td>${bloodBadge(d.bloodGroup)}</td>
                <td class="col-actions">
                    <button type="button" class="btn btn-secondary btn-xs" data-edit-donor="${d.id}">Edit</button>
                </td>
            </tr>
        `).join('');
    }

    function openEditDonorModal(donorId) {
        const donor = service.findDonorById(donorId);
        if (!donor) return;
        document.getElementById('edit-donor-id').value = donor.id;
        document.getElementById('edit-donor-name').value = donor.name;
        document.getElementById('edit-donor-age').value = donor.age;
        document.getElementById('edit-donor-contact').value = donor.contactNumber;
        document.getElementById('edit-donor-group').value = donor.bloodGroup;
        setFormError('edit-donor-error', '');
        document.getElementById('edit-donor-modal').hidden = false;
    }

    function closeEditDonorModal() {
        document.getElementById('edit-donor-modal').hidden = true;
    }

    // -------------------- SEARCH & COMPATIBILITY --------------------

    function renderDonorMatchList(donors, emptyMsg) {
        if (donors.length === 0) {
            return `<p class="empty-state">${escapeHtml(emptyMsg)}</p>`;
        }
        return `
            <p class="result-count"><strong>${donors.length}</strong> donor${donors.length === 1 ? '' : 's'} found:</p>
            <ul class="compact-list">
                ${donors.map((d) => `
                    <li>
                        <div class="compact-list-main">
                            <strong>#${d.id} ${escapeHtml(d.name)}</strong> (Age ${d.age})
                            <div class="muted">${escapeHtml(d.contactNumber)}</div>
                        </div>
                        ${bloodBadge(d.bloodGroup)}
                    </li>
                `).join('')}
            </ul>
        `;
    }

    function runExactSearch() {
        const group = document.getElementById('exact-search-group').value;
        const matches = service.searchDonorsByBloodGroup(group);
        document.getElementById('exact-search-results').innerHTML = renderDonorMatchList(
            matches,
            `No donors found with blood group ${group}.`
        );
    }

    function runCompatibleSearch() {
        const recipient = document.getElementById('compatible-recipient-group').value;
        const compatibleGroups = service.getCompatibleDonorGroups(recipient);
        const matches = service.findCompatibleDonors(recipient);

        const groupPills = compatibleGroups.map((g) => bloodBadge(g)).join(' ');
        document.getElementById('compatible-search-results').innerHTML = `
            <div class="compatible-groups-bar">
                <span class="muted">Compatible donor groups for <strong>${escapeHtml(recipient)}</strong>:</span>
                <div class="pill-row">${groupPills}</div>
            </div>
            ${renderDonorMatchList(matches, `No potential compatible donors registered for ${recipient}.`)}
        `;
    }

    function renderBloodChartView() {
        const rows = VALID_BLOOD_GROUPS.map((group) => {
            const acceptsFrom = service.getCompatibleDonorGroups(group)
                .map((g) => bloodBadge(g))
                .join(' ');
            const donatesTo = service.getCanDonateToGroups(group)
                .map((g) => bloodBadge(g))
                .join(' ');

            return `
                <tr>
                    <td>${bloodBadge(group)}</td>
                    <td><div class="chart-pill-list">${acceptsFrom}</div></td>
                    <td><div class="chart-pill-list">${donatesTo}</div></td>
                </tr>
            `;
        }).join('');

        document.getElementById('blood-chart-content').innerHTML = `
            <div class="chart-highlight-grid">
                <div class="chart-highlight-box">
                    <strong>${bloodBadge('O-')} Universal Red-Cell Donor</strong>
                    <p class="muted">Can donate red cells to all 8 ABO/Rh blood groups, but accepts only O-.</p>
                </div>
                <div class="chart-highlight-box">
                    <strong>${bloodBadge('AB+')} Universal Red-Cell Recipient</strong>
                    <p class="muted">Can accept red cells from all 8 ABO/Rh blood groups, and donates to AB+.</p>
                </div>
            </div>

            <div class="table-wrap">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Blood Group</th>
                            <th>Accepts From (Compatible Donors)</th>
                            <th>Can Donate To (Compatible Recipients)</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>

            <div class="alert alert-warning" style="margin-top: 1rem; margin-bottom: 0;">
                Standard ABO / Rh red-blood-cell reference. Final transfusion compatibility must always be confirmed by laboratory cross-matching and qualified medical staff.
            </div>
        `;
    }

    // -------------------- BLOOD REQUESTS FIFO QUEUE --------------------

    function renderRequestsQueueView() {
        const queueItems = service.getPendingRequests();
        document.getElementById('queue-summary').textContent =
            `${queueItems.length} pending blood request${queueItems.length === 1 ? '' : 's'} in FIFO order`;

        const processPanel = document.getElementById('fifo-process-panel');
        const peeked = service.peekNextRequest();

        if (!peeked) {
            processPanel.innerHTML = `<p class="empty-state">Queue is empty. Add a blood request to begin.</p>`;
        } else {
            const { request, compatibleDonors } = peeked;
            const hasMatches = compatibleDonors.length > 0;
            processPanel.innerHTML = `
                <div class="head-request-card">
                    <div class="queue-preview-top">
                        <span class="badge badge-crimson">HEAD · Request #${request.requestId}</span>
                        ${bloodBadge(request.bloodGroup)}
                    </div>
                    <h4>${escapeHtml(request.patientName)} — ${escapeHtml(request.hospital)}</h4>
                    <p class="muted">Remaining Needed: <strong>${request.remainingUnits} / ${request.units} units</strong></p>
                </div>

                <div class="sub-section">
                    <h4>Potential Compatible Donors (${compatibleDonors.length})</h4>
                    ${renderDonorMatchList(
                        compatibleDonors,
                        'No potential donor matches registered yet.'
                    )}
                </div>

                <div class="alert alert-warning">
                    Preliminary match only. Confirm suitability in <strong>Admin Fulfillment</strong> or verify externally before polling.
                </div>

                <div class="process-actions">
                    <button type="button" class="btn btn-primary" data-fulfill-request="${request.requestId}">
                        Fulfill in Admin
                    </button>
                    <button type="button" class="btn btn-secondary" id="btn-poll-request" ${hasMatches ? '' : 'disabled'}>
                        Poll Head (FIFO)
                    </button>
                    ${!hasMatches ? `
                        <button type="button" class="btn btn-ghost btn-sm" id="btn-force-poll-request">
                            Remove Anyway
                        </button>
                    ` : ''}
                </div>
            `;
        }

        const listEl = document.getElementById('pending-queue-list');
        if (queueItems.length === 0) {
            listEl.innerHTML = `<p class="empty-state">There are no pending blood requests.</p>`;
        } else {
            listEl.innerHTML = queueItems.map((req, idx) => {
                const posLabel = idx === 0
                    ? '<span class="badge badge-crimson">HEAD (#1)</span>'
                    : (idx === queueItems.length - 1
                        ? `<span class="badge badge-subtle">TAIL (#${idx + 1})</span>`
                        : `<span class="badge badge-subtle">#${idx + 1}</span>`);

                return `
                    <div class="queue-item ${idx === 0 ? 'queue-item-head' : ''}">
                        <div class="queue-item-left">
                            <div class="queue-item-meta">
                                ${posLabel}
                                <code>Req #${req.requestId}</code>
                            </div>
                            <strong>${escapeHtml(req.patientName)}</strong>
                            <div class="muted">${escapeHtml(req.hospital)} · Needs ${req.remainingUnits}/${req.units} unit${req.units > 1 ? 's' : ''}</div>
                        </div>
                        <div class="queue-item-right">
                            ${bloodBadge(req.bloodGroup)}
                            <button type="button" class="btn btn-secondary btn-xs" data-fulfill-request="${req.requestId}">Fulfill</button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    // -------------------- ADMIN COMPLETE DONATION PROCESS --------------------

    function renderAdminView() {
        const requests = service.getPendingRequests();
        const donors = service.getAllDonors();

        const reqSelect = document.getElementById('admin-request-select');
        const prevReqVal = reqSelect.value;

        if (requests.length === 0) {
            reqSelect.innerHTML = `<option value="">No pending recipient requests in queue</option>`;
        } else {
            reqSelect.innerHTML = requests.map((req) =>
                `<option value="${req.requestId}">${escapeHtml(req.patientName)} — ${escapeHtml(req.bloodGroup)}</option>`
            ).join('');
            if (prevReqVal && requests.some((r) => String(r.requestId) === prevReqVal)) {
                reqSelect.value = prevReqVal;
            }
        }

        const donorSelect = document.getElementById('admin-donor-select');
        const prevDonorVal = donorSelect.value;

        if (donors.length === 0) {
            donorSelect.innerHTML = `<option value="">No registered donors available</option>`;
        } else {
            donorSelect.innerHTML = `<option value="">Select a registered donor...</option>` + donors.map((d) =>
                `<option value="${d.id}">#${d.id} — ${escapeHtml(d.name)} (${escapeHtml(d.bloodGroup)}, Age ${d.age})</option>`
            ).join('');
            if (prevDonorVal && donors.some((d) => String(d.id) === prevDonorVal)) {
                donorSelect.value = prevDonorVal;
            }
        }

        const dateInput = document.getElementById('admin-date');
        if (!dateInput.value) {
            dateInput.value = todayIso();
        }

        updateAdminLiveChecks();

        const fulfilled = service.getFulfilledRequests();
        document.getElementById('fulfilled-summary').textContent =
            `${fulfilled.length} fulfilled request${fulfilled.length === 1 ? '' : 's'}`;

        const fulfilledBody = document.getElementById('fulfilled-table-body');
        if (fulfilled.length === 0) {
            fulfilledBody.innerHTML = `<tr><td colspan="8" class="empty-cell">No recipient requests fulfilled yet.</td></tr>`;
        } else {
            fulfilledBody.innerHTML = [...fulfilled].reverse().map((item) => `
                <tr>
                    <td><code>#${item.requestId}</code></td>
                    <td><strong>${escapeHtml(item.patientName)}</strong></td>
                    <td>${escapeHtml(item.hospital)}</td>
                    <td>${bloodBadge(item.bloodGroup)}</td>
                    <td>${item.units}</td>
                    <td>${escapeHtml(item.donorName || '—')}</td>
                    <td><span class="badge badge-success">${escapeHtml(item.method)}</span></td>
                    <td>${escapeHtml(item.fulfilledAt)}</td>
                </tr>
            `).join('');
        }
    }

    function getBriefAdminFailureReason(evaluation) {
        const { checks, donor, request, parsedUnits } = evaluation;
        if (!checks.recipientSelected.passed) {
            return 'Select a pending recipient request first.';
        }
        if (!checks.donorSelected.passed) {
            return 'Select a registered donor first.';
        }
        if (!checks.bloodGroupCompatible.passed) {
            return `Incompatible blood group: ${donor.bloodGroup} donor cannot donate to ${request.bloodGroup} recipient.`;
        }
        if (!checks.unitsNeededValid.passed) {
            if (parsedUnits === null) {
                return 'Enter a valid whole number of units (1–100).';
            }
            return `Requested ${parsedUnits} unit(s) exceeds needed (${request.remainingUnits}).`;
        }
        if (!checks.donorAgeEligible.passed) {
            return `Donor age (${donor.age}) is outside eligible 18–100 range.`;
        }
        if (!checks.medicalVerified.passed) {
            return 'Confirm medical screening verification before completing.';
        }
        return 'Eligibility checks failed.';
    }

    function updateAdminLiveChecks(announceIssue = false) {
        const requestId = document.getElementById('admin-request-select').value;
        const donorId = document.getElementById('admin-donor-select').value;
        const units = document.getElementById('admin-units').value;
        const medicalVerified = document.getElementById('admin-medical-verified').checked;

        const evaluation = service.evaluateDonationCompletion({
            requestId,
            donorId,
            units,
            medicalVerified
        });

        const checksEl = document.getElementById('admin-checks-panel');
        checksEl.innerHTML = Object.values(evaluation.checks).map((check) => `
            <div class="check-row ${check.passed ? 'check-pass' : 'check-fail'}">
                <div class="check-icon">${checkStatusIcon(check.passed)}</div>
                <div class="check-body">
                    <div class="check-top">
                        <strong>${escapeHtml(check.label)}</strong>
                        <span class="badge ${check.passed ? 'badge-success' : 'badge-crimson'}">${check.passed ? 'PASS' : 'FAIL'}</span>
                    </div>
                    <div class="muted">${escapeHtml(check.detail)}</div>
                </div>
            </div>
        `).join('');

        if (announceIssue && evaluation.donor && evaluation.request) {
            if (!evaluation.checks.bloodGroupCompatible.passed) {
                showToast(
                    `Incompatible match: ${evaluation.donor.bloodGroup} cannot donate to ${evaluation.request.bloodGroup}.`,
                    'error'
                );
            } else if (!evaluation.checks.unitsNeededValid.passed) {
                showToast(
                    `Invalid units: recipient needs ${evaluation.request.remainingUnits} unit(s).`,
                    'error'
                );
            }
        }

        return evaluation;
    }

    // -------------------- DONATION RECORDS --------------------

    function renderDonationsView() {
        const donors = service.getAllDonors();
        const selectEl = document.getElementById('donation-donor-select');
        const currentSelected = selectEl.value;

        if (donors.length === 0) {
            selectEl.innerHTML = `<option value="">No donors registered yet</option>`;
        } else {
            selectEl.innerHTML = `<option value="">Select a donor...</option>` + donors.map((d) => `
                <option value="${d.id}">#${d.id} — ${escapeHtml(d.name)} (${escapeHtml(d.bloodGroup)})</option>
            `).join('');
            if (currentSelected && donors.some((d) => String(d.id) === currentSelected)) {
                selectEl.value = currentSelected;
            }
        }

        const dateInput = document.getElementById('donation-date');
        if (!dateInput.value) {
            dateInput.value = todayIso();
        }

        const records = service.getDonationRecords();
        document.getElementById('donations-summary').textContent =
            `${records.length} donation record${records.length === 1 ? '' : 's'} stored`;

        const tbody = document.getElementById('donations-table-body');
        if (records.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">No donation records available yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = [...records].reverse().map((rec) => {
            const recipientLine = rec.recipientInfo
                ? `<div class="recipient-tag">For Req #${rec.recipientInfo.requestId}: ${escapeHtml(rec.recipientInfo.patientName)}</div>`
                : '';
            return `
                <tr>
                    <td><code>#${rec.donationId}</code></td>
                    <td><strong>${escapeHtml(rec.donorName)}</strong> <span class="muted">(#${rec.donorId})</span></td>
                    <td>${bloodBadge(rec.bloodGroup)}</td>
                    <td>${rec.units}</td>
                    <td>${escapeHtml(rec.donationDate)}</td>
                    <td>${recipientLine}${escapeHtml(rec.notes)}</td>
                </tr>
            `;
        }).join('');
    }

    // -------------------- DATA STRUCTURES LIVE INSPECTOR --------------------

    function renderInspectorView() {
        const snap = service.getDataStructureSnapshot();
        const bucketRows = VALID_BLOOD_GROUPS.map((group) => {
            const list = snap.donorsHashMap[group] || [];
            const chips = list.length > 0
                ? list.map((d) => `<span class="ds-chip">#${d.id} ${escapeHtml(d.name)}</span>`).join(' ')
                : `<span class="muted">empty [ ]</span>`;

            return `
                <div class="bucket-row">
                    <div class="bucket-key">${bloodBadge(group)} <span class="muted">(${list.length})</span></div>
                    <div class="bucket-values">${chips}</div>
                </div>
            `;
        }).join('');

        const queueChain = snap.requestsQueue.length > 0
            ? snap.requestsQueue.map((req, idx) => `
                <div class="queue-node-box ${idx === 0 ? 'head' : ''}">
                    <div class="muted">${idx === 0 ? 'HEAD' : `#${idx + 1}`}</div>
                    <strong>Req #${req.requestId}</strong>
                    <div>${escapeHtml(req.patientName)} (${req.remainingUnits}/${req.units}u)</div>
                    ${bloodBadge(req.bloodGroup)}
                </div>
            `).join('<span class="queue-arrow" aria-hidden="true">→</span>')
            : `<p class="empty-state">Queue is empty (HEAD = null, TAIL = null)</p>`;

        document.getElementById('inspector-content').innerHTML = `
            <div class="inspector-grid" style="margin-bottom: 0;">
                <div class="inspector-panel">
                    <h3>1. HashMap&lt;String, ArrayList&lt;Donor&gt;&gt;</h3>
                    <p class="muted">O(1) lookup indexed by blood group key.</p>
                    <div class="bucket-list">${bucketRows}</div>
                </div>

                <div class="inspector-panel">
                    <h3>2. Queue&lt;BloodRequest&gt; (FIFO)</h3>
                    <p class="muted">Enqueue via <code>add()</code>, inspect via <code>peek()</code>, dequeue via <code>poll()</code>.</p>
                    <div class="queue-chain">${queueChain}</div>
                </div>
            </div>
        `;
    }

    // -------------------- RENDER COORDINATOR --------------------

    function renderAll() {
        renderGlobalStats();
        if (currentView === 'cover') renderCoverPage();
        if (currentView === 'dashboard') renderDashboard();
        if (currentView === 'donors') renderDonorsTable();
        if (currentView === 'requests') renderRequestsQueueView();
        if (currentView === 'admin') renderAdminView();
        if (currentView === 'search') {
            runExactSearch();
            runCompatibleSearch();
        }
        if (currentView === 'chart') renderBloodChartView();
        if (currentView === 'donations') renderDonationsView();
        if (currentView === 'inspector') renderInspectorView();
    }

    // -------------------- EVENT BINDINGS --------------------

    function bindEvents() {
        document.querySelectorAll('.nav-item').forEach((btn) => {
            btn.addEventListener('click', () => switchView(btn.dataset.view));
        });

        document.getElementById('mobile-menu-toggle').addEventListener('click', () => {
            const isOpen = document.getElementById('sidebar').classList.contains('open');
            setSidebarOpen(!isOpen);
        });

        document.getElementById('sidebar-backdrop').addEventListener('click', () => setSidebarOpen(false));

        document.addEventListener('click', (e) => {
            const gotoBtn = e.target.closest('[data-goto]');
            if (gotoBtn) {
                switchView(gotoBtn.dataset.goto);
                return;
            }

            const quickGroupBtn = e.target.closest('[data-quick-group]');
            if (quickGroupBtn) {
                const group = quickGroupBtn.dataset.quickGroup;
                document.getElementById('exact-search-group').value = group;
                document.getElementById('compatible-recipient-group').value = group;
                switchView('search');
                return;
            }

            const fulfillBtn = e.target.closest('[data-fulfill-request]');
            if (fulfillBtn) {
                const reqId = fulfillBtn.dataset.fulfillRequest;
                switchView('admin');
                const reqSelect = document.getElementById('admin-request-select');
                if (reqSelect.querySelector(`option[value="${reqId}"]`)) {
                    reqSelect.value = reqId;
                    updateAdminLiveChecks();
                }
                return;
            }

            const editBtn = e.target.closest('[data-edit-donor]');
            if (editBtn) {
                openEditDonorModal(Number(editBtn.dataset.editDonor));
                return;
            }

            if (e.target.id === 'btn-poll-request') {
                try {
                    const { processedRequest } = service.processNextRequest();
                    showToast(`Request #${processedRequest.requestId} processed and removed (FIFO).`);
                    renderAll();
                } catch (err) {
                    showToast(err.message, 'error');
                }
                return;
            }

            if (e.target.id === 'btn-force-poll-request') {
                try {
                    const { processedRequest } = service.processNextRequest({ allowWithoutMatch: true });
                    showToast(`Request #${processedRequest.requestId} removed from queue.`, 'info');
                    renderAll();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            }
        });

        // Sample Data / Clear Data
        document.getElementById('btn-load-sample').addEventListener('click', () => {
            service.loadSampleData();
            showToast('Loaded sample donors, requests, and donation records.');
            renderAll();
        });

        document.getElementById('btn-clear-data').addEventListener('click', () => {
            service.clearAllData();
            showToast('All records cleared.', 'info');
            renderAll();
        });

        // Register Donor Form
        document.getElementById('register-donor-form').addEventListener('submit', (e) => {
            e.preventDefault();
            setFormError('register-donor-error', '');
            try {
                const donor = service.registerDonor({
                    name: document.getElementById('donor-name').value,
                    age: document.getElementById('donor-age').value,
                    contactNumber: document.getElementById('donor-contact').value,
                    bloodGroup: document.getElementById('donor-blood-group').value
                });
                e.target.reset();
                showToast(`Donor #${donor.id} (${donor.name}) registered in ${donor.bloodGroup}.`);
                renderAll();
            } catch (err) {
                setFormError('register-donor-error', err.message);
            }
        });

        document.getElementById('donor-filter-input').addEventListener('input', renderDonorsTable);

        // Edit Donor Modal
        document.getElementById('close-edit-modal').addEventListener('click', closeEditDonorModal);
        document.getElementById('cancel-edit-modal').addEventListener('click', closeEditDonorModal);
        document.getElementById('edit-donor-modal').addEventListener('click', (e) => {
            if (e.target.id === 'edit-donor-modal') closeEditDonorModal();
        });

        document.getElementById('edit-donor-form').addEventListener('submit', (e) => {
            e.preventDefault();
            setFormError('edit-donor-error', '');
            try {
                const id = document.getElementById('edit-donor-id').value;
                const updated = service.updateDonor(id, {
                    name: document.getElementById('edit-donor-name').value,
                    age: document.getElementById('edit-donor-age').value,
                    contactNumber: document.getElementById('edit-donor-contact').value,
                    bloodGroup: document.getElementById('edit-donor-group').value
                });
                closeEditDonorModal();
                showToast(`Donor #${updated.id} updated successfully.`);
                renderAll();
            } catch (err) {
                setFormError('edit-donor-error', err.message);
            }
        });

        // Search Forms
        document.getElementById('exact-search-form').addEventListener('submit', (e) => {
            e.preventDefault();
            runExactSearch();
        });
        document.getElementById('exact-search-group').addEventListener('change', runExactSearch);

        document.getElementById('compatible-search-form').addEventListener('submit', (e) => {
            e.preventDefault();
            runCompatibleSearch();
        });
        document.getElementById('compatible-recipient-group').addEventListener('change', runCompatibleSearch);

        // Add Blood Request Form
        document.getElementById('add-request-form').addEventListener('submit', (e) => {
            e.preventDefault();
            setFormError('add-request-error', '');
            try {
                const req = service.addBloodRequest({
                    patientName: document.getElementById('request-patient').value,
                    hospital: document.getElementById('request-hospital').value,
                    bloodGroup: document.getElementById('request-blood-group').value,
                    units: document.getElementById('request-units').value
                });
                e.target.reset();
                document.getElementById('request-units').value = '1';
                showToast(`Request #${req.requestId} added to FIFO queue.`);
                renderAll();
            } catch (err) {
                setFormError('add-request-error', err.message);
            }
        });

        // Admin Complete Donation Process Form (Live Check Updates + Submit)
        ['admin-request-select', 'admin-donor-select', 'admin-units'].forEach((id) => {
            const el = document.getElementById(id);
            el.addEventListener('change', () => updateAdminLiveChecks(true));
        });

        document.getElementById('admin-units').addEventListener('input', () => updateAdminLiveChecks(false));
        document.getElementById('admin-medical-verified').addEventListener('change', () => updateAdminLiveChecks(false));

        document.getElementById('admin-complete-form').addEventListener('submit', (e) => {
            e.preventDefault();
            setFormError('admin-complete-error', '');
            const evaluation = updateAdminLiveChecks(false);
            if (!evaluation.allPassed) {
                const briefReason = getBriefAdminFailureReason(evaluation);
                showToast(briefReason, 'error');
                return;
            }
            try {
                const result = service.completeDonationProcess({
                    requestId: document.getElementById('admin-request-select').value,
                    donorId: document.getElementById('admin-donor-select').value,
                    units: document.getElementById('admin-units').value,
                    notes: document.getElementById('admin-notes').value,
                    donationDate: document.getElementById('admin-date').value,
                    medicalVerified: document.getElementById('admin-medical-verified').checked
                });
                document.getElementById('admin-notes').value = '';
                document.getElementById('admin-medical-verified').checked = false;
                document.getElementById('admin-units').value = '1';

                const statusMsg = result.requestFulfilled
                    ? `Donation #${result.donationRecord.donationId} completed — Request #${result.request.requestId} fulfilled.`
                    : `Donation #${result.donationRecord.donationId} completed — ${result.request.remainingUnits} unit(s) remaining.`;

                showToast(statusMsg);
                renderAll();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });

        // Add Donation Record Form
        document.getElementById('add-donation-form').addEventListener('submit', (e) => {
            e.preventDefault();
            setFormError('add-donation-error', '');
            try {
                const rec = service.addDonationRecord({
                    donorId: document.getElementById('donation-donor-select').value,
                    units: document.getElementById('donation-units').value,
                    donationDate: document.getElementById('donation-date').value,
                    notes: document.getElementById('donation-notes').value
                });
                document.getElementById('donation-notes').value = '';
                document.getElementById('donation-units').value = '1';
                showToast(`Donation #${rec.donationId} logged for ${rec.donorName}.`);
                renderAll();
            } catch (err) {
                setFormError('add-donation-error', err.message);
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        bindEvents();
        renderAll();
        if (restored && service.getStats().totalDonors > 0) {
            showToast('Restored saved session.', 'info');
        }
    });
})();
