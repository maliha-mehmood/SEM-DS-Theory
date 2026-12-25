(function (root) {
    'use strict';

    const ds = (typeof module !== 'undefined' && module.exports)
        ? require('./dataStructures')
        : root.BDMS;

    const { ArrayList, HashMap, Queue, Donor, BloodRequest, DonationRecord } = ds;

    const VALID_BLOOD_GROUPS = Object.freeze([
        'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'
    ]);

    const STORAGE_KEY = 'hitms_blood_donor_system_v2';

    const COMPATIBILITY_MAP = Object.freeze({
        'O-': ['O-'],
        'O+': ['O-', 'O+'],
        'A-': ['O-', 'A-'],
        'A+': ['O-', 'O+', 'A-', 'A+'],
        'B-': ['O-', 'B-'],
        'B+': ['O-', 'O+', 'B-', 'B+'],
        'AB-': ['O-', 'A-', 'B-', 'AB-'],
        'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
    });

    function todayIsoDate() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function parseWholeInt(value, fieldLabel, min, max) {
        if (value === null || value === undefined || String(value).trim() === '') {
            throw new Error(`${fieldLabel} cannot be empty.`);
        }
        const trimmed = String(value).trim();
        if (!/^-?\d+$/.test(trimmed)) {
            throw new Error(`${fieldLabel} must be a whole number.`);
        }
        const num = Number(trimmed);
        if (!Number.isSafeInteger(num) || num < min || num > max) {
            throw new Error(`${fieldLabel} must be between ${min} and ${max}.`);
        }
        return num;
    }

    function validateNonEmpty(value, fieldLabel) {
        const trimmed = value === null || value === undefined ? '' : String(value).trim();
        if (!trimmed) {
            throw new Error(`${fieldLabel} cannot be empty.`);
        }
        return trimmed;
    }

    function validateBloodGroup(value) {
        const group = value === null || value === undefined ? '' : String(value).trim().toUpperCase();
        if (!VALID_BLOOD_GROUPS.includes(group)) {
            throw new Error('Invalid blood group. Use A+, A-, B+, B-, AB+, AB-, O+, or O-.');
        }
        return group;
    }

    function validateContactNumber(value) {
        const contact = value === null || value === undefined ? '' : String(value).trim();
        if (!/^\+?[0-9]{7,15}$/.test(contact)) {
            throw new Error('Enter a valid contact number (7 to 15 digits, optional leading +).');
        }
        return contact;
    }

    class BloodBankService {
        constructor(options = {}) {
            this.storage = options.storage !== undefined
                ? options.storage
                : (typeof localStorage !== 'undefined' ? localStorage : null);
            this.autoPersist = options.autoPersist !== undefined ? options.autoPersist : true;

            this.donors = new ArrayList();
            this.donorsByBloodGroup = new HashMap();
            this.bloodRequests = new Queue();
            this.donationRecords = new ArrayList();
            this.fulfilledRequests = new ArrayList();

            this.nextDonorId = 1;
            this.nextRequestId = 1;
            this.nextDonationId = 1;

            this.initializeBloodGroups();
        }

        initializeBloodGroups() {
            this.donorsByBloodGroup.clear();
            for (const group of VALID_BLOOD_GROUPS) {
                this.donorsByBloodGroup.put(group, new ArrayList());
            }
        }

        // -------------------- DONOR REGISTRATION & MANAGEMENT --------------------

        registerDonor({ name, age, contactNumber, bloodGroup }) {
            const cleanName = validateNonEmpty(name, 'Donor name');
            const cleanAge = parseWholeInt(age, 'Donor age', 18, 100);
            const cleanContact = validateContactNumber(contactNumber);
            const cleanGroup = validateBloodGroup(bloodGroup);

            const donor = new Donor(
                this.nextDonorId++,
                cleanName,
                cleanAge,
                cleanContact,
                cleanGroup
            );

            this.donors.add(donor);
            this.donorsByBloodGroup.get(cleanGroup).add(donor);
            this.persist();

            return donor;
        }

        getAllDonors() {
            return this.donors.toArray();
        }

        findDonorById(id) {
            const numericId = Number(id);
            return this.donors.find((donor) => donor.id === numericId);
        }

        updateDonor(id, { name, age, contactNumber, bloodGroup }) {
            const numericId = parseWholeInt(id, 'Donor ID', 1, Number.MAX_SAFE_INTEGER);
            const donor = this.findDonorById(numericId);
            if (!donor) {
                throw new Error(`Donor ID #${numericId} not found.`);
            }

            const cleanName = validateNonEmpty(name, 'Donor name');
            const cleanAge = parseWholeInt(age, 'Donor age', 18, 100);
            const cleanContact = validateContactNumber(contactNumber);
            const cleanGroup = validateBloodGroup(bloodGroup);

            const previousGroup = donor.bloodGroup;
            if (previousGroup !== cleanGroup) {
                this.donorsByBloodGroup.get(previousGroup).remove(donor);
                this.donorsByBloodGroup.get(cleanGroup).add(donor);
            }

            donor.name = cleanName;
            donor.age = cleanAge;
            donor.contactNumber = cleanContact;
            donor.bloodGroup = cleanGroup;

            this.persist();
            return donor;
        }

        // -------------------- SEARCH & COMPATIBILITY --------------------

        searchDonorsByBloodGroup(bloodGroup) {
            const cleanGroup = validateBloodGroup(bloodGroup);
            const bucket = this.donorsByBloodGroup.get(cleanGroup);
            return bucket ? bucket.toArray() : [];
        }

        canDonateRedCellsTo(donorGroup, recipientGroup) {
            const allowedDonors = COMPATIBILITY_MAP[recipientGroup];
            return Array.isArray(allowedDonors) ? allowedDonors.includes(donorGroup) : false;
        }

        getCompatibleDonorGroups(recipientGroup) {
            const cleanRecipient = validateBloodGroup(recipientGroup);
            return [...COMPATIBILITY_MAP[cleanRecipient]];
        }

        getCanDonateToGroups(donorGroup) {
            const cleanDonor = validateBloodGroup(donorGroup);
            return VALID_BLOOD_GROUPS.filter((recipient) =>
                this.canDonateRedCellsTo(cleanDonor, recipient)
            );
        }

        findCompatibleDonors(recipientGroup) {
            const cleanRecipient = validateBloodGroup(recipientGroup);
            const matches = new ArrayList();

            for (const donorGroup of VALID_BLOOD_GROUPS) {
                if (this.canDonateRedCellsTo(donorGroup, cleanRecipient)) {
                    const groupBucket = this.donorsByBloodGroup.get(donorGroup);
                    if (groupBucket) {
                        for (const donor of groupBucket) {
                            matches.add(donor);
                        }
                    }
                }
            }

            return matches.toArray();
        }

        // -------------------- BLOOD REQUESTS (FIFO QUEUE) --------------------

        addBloodRequest({ patientName, hospital, bloodGroup, units }) {
            const cleanPatient = validateNonEmpty(patientName, 'Patient name');
            const cleanHospital = validateNonEmpty(hospital, 'Hospital/clinic name');
            const cleanGroup = validateBloodGroup(bloodGroup);
            const cleanUnits = parseWholeInt(units, 'Requested units', 1, 100);

            const request = new BloodRequest(
                this.nextRequestId++,
                cleanPatient,
                cleanHospital,
                cleanGroup,
                cleanUnits
            );

            this.bloodRequests.add(request);
            this.persist();
            return request;
        }

        findRequestById(requestId) {
            const numericId = Number(requestId);
            return this.bloodRequests.find((req) => req.requestId === numericId);
        }

        getPendingRequests() {
            return this.bloodRequests.toArray();
        }

        getFulfilledRequests() {
            return this.fulfilledRequests.toArray();
        }

        peekNextRequest() {
            const nextRequest = this.bloodRequests.peek();
            if (!nextRequest) {
                return null;
            }
            const compatibleDonors = this.findCompatibleDonors(nextRequest.bloodGroup);
            return {
                request: nextRequest,
                compatibleDonors
            };
        }

        processNextRequest({ allowWithoutMatch = false } = {}) {
            const head = this.bloodRequests.peek();
            if (!head) {
                throw new Error('No blood requests are waiting in the queue.');
            }

            const matches = this.findCompatibleDonors(head.bloodGroup);
            if (matches.length === 0 && !allowWithoutMatch) {
                throw new Error(
                    `No potential donor matches found for ${head.bloodGroup}. Request #${head.requestId} remains pending in the queue.`
                );
            }

            const processed = this.bloodRequests.poll();
            this.fulfilledRequests.add({
                requestId: processed.requestId,
                patientName: processed.patientName,
                hospital: processed.hospital,
                bloodGroup: processed.bloodGroup,
                units: processed.units,
                fulfilledAt: todayIsoDate(),
                method: 'FIFO Queue Poll'
            });
            this.persist();
            return {
                processedRequest: processed,
                compatibleDonors: matches
            };
        }

        // -------------------- ADMIN COMPLETE DONATION PROCESS --------------------

        evaluateDonationCompletion({ requestId, donorId, units, medicalVerified = false }) {
            const donor = donorId ? this.findDonorById(donorId) : null;
            const request = requestId ? this.findRequestById(requestId) : null;

            let parsedUnits = null;
            let unitsNumericValid = false;
            try {
                if (units !== null && units !== undefined && String(units).trim() !== '') {
                    parsedUnits = parseWholeInt(units, 'Units', 1, 100);
                    unitsNumericValid = true;
                }
            } catch (_err) {
                unitsNumericValid = false;
            }

            const donorExists = Boolean(donor);
            const requestExists = Boolean(request);
            const donorAgeEligible = donorExists && donor.age >= 18 && donor.age <= 100;
            const bloodGroupCompatible = donorExists && requestExists
                ? this.canDonateRedCellsTo(donor.bloodGroup, request.bloodGroup)
                : false;

            const neededUnits = requestExists ? request.remainingUnits : 0;
            const unitsNeededValid = requestExists && unitsNumericValid && parsedUnits >= 1 && parsedUnits <= neededUnits;
            const medicalCheckPassed = Boolean(medicalVerified);

            const checks = {
                donorSelected: {
                    passed: donorExists,
                    label: 'Registered Donor Selected',
                    detail: donorExists
                        ? `#${donor.id} ${donor.name} (${donor.bloodGroup}, Age ${donor.age})`
                        : 'Select a registered donor.'
                },
                recipientSelected: {
                    passed: requestExists,
                    label: 'Pending Recipient Request Selected',
                    detail: requestExists
                        ? `Req #${request.requestId} — ${request.patientName} (Needs ${request.remainingUnits} unit(s) of ${request.bloodGroup})`
                        : 'Select a pending recipient request from the queue.'
                },
                bloodGroupCompatible: {
                    passed: bloodGroupCompatible,
                    label: 'Blood Group Compatibility Check',
                    detail: !donorExists || !requestExists
                        ? 'Awaiting both donor and recipient selection.'
                        : (bloodGroupCompatible
                            ? `PASS: Donor ${donor.bloodGroup} is compatible with Recipient ${request.bloodGroup}.`
                            : `FAIL: Donor ${donor.bloodGroup} cannot donate red cells to Recipient ${request.bloodGroup}.`)
                },
                unitsNeededValid: {
                    passed: unitsNeededValid,
                    label: 'Units Needed & Quantity Check',
                    detail: !requestExists
                        ? 'Awaiting recipient request.'
                        : (!unitsNumericValid
                            ? 'Enter a whole number of units (1–100).'
                            : (parsedUnits <= neededUnits
                                ? `PASS: ${parsedUnits} unit(s) fits within remaining needed (${neededUnits} unit(s)).`
                                : `FAIL: ${parsedUnits} unit(s) exceeds remaining needed (${neededUnits} unit(s)).`))
                },
                donorAgeEligible: {
                    passed: donorAgeEligible,
                    label: 'Donor Age Eligibility (18–100)',
                    detail: !donorExists
                        ? 'Awaiting donor selection.'
                        : (donorAgeEligible ? `PASS: Donor age ${donor.age} is eligible.` : `FAIL: Donor age ${donor.age} is outside 18–100.`)
                },
                medicalVerified: {
                    passed: medicalCheckPassed,
                    label: 'Admin Medical Screening Confirmation',
                    detail: medicalCheckPassed
                        ? 'PASS: Confirmed by admin / qualified professional.'
                        : 'Confirm pre-transfusion screening before completion.'
                }
            };

            const allPassed = Object.values(checks).every((c) => c.passed);

            return {
                donor,
                request,
                parsedUnits,
                checks,
                allPassed
            };
        }

        completeDonationProcess({ requestId, donorId, units, notes, medicalVerified = false, donationDate = null }) {
            const evaluation = this.evaluateDonationCompletion({
                requestId,
                donorId,
                units,
                medicalVerified
            });

            if (!evaluation.allPassed) {
                const failedReasons = Object.values(evaluation.checks)
                    .filter((c) => !c.passed)
                    .map((c) => c.detail)
                    .join(' ');
                throw new Error(`Cannot complete donation process: ${failedReasons}`);
            }

            const { donor, request, parsedUnits } = evaluation;
            const cleanNotes = validateNonEmpty(
                notes || `Fulfilled Request #${request.requestId} for ${request.patientName}`,
                'Admin completion notes'
            );
            const cleanDate = donationDate ? validateNonEmpty(donationDate, 'Donation date') : todayIsoDate();

            const record = new DonationRecord(
                this.nextDonationId++,
                donor.id,
                donor.name,
                donor.bloodGroup,
                parsedUnits,
                cleanDate,
                cleanNotes,
                {
                    requestId: request.requestId,
                    patientName: request.patientName,
                    hospital: request.hospital,
                    recipientBloodGroup: request.bloodGroup
                }
            );

            this.donationRecords.add(record);
            request.remainingUnits -= parsedUnits;

            let requestFulfilled = false;
            if (request.remainingUnits <= 0) {
                request.remainingUnits = 0;
                requestFulfilled = true;
                this.bloodRequests.remove(request);
                this.fulfilledRequests.add({
                    requestId: request.requestId,
                    patientName: request.patientName,
                    hospital: request.hospital,
                    bloodGroup: request.bloodGroup,
                    units: request.units,
                    fulfilledAt: cleanDate,
                    donorName: donor.name,
                    method: 'Admin Donation Completion'
                });
            }

            this.persist();
            return {
                donationRecord: record,
                request,
                requestFulfilled,
                evaluation
            };
        }

        // -------------------- DONATION RECORDS --------------------

        addDonationRecord({ donorId, units, notes, donationDate = null }) {
            const numericDonorId = parseWholeInt(donorId, 'Donor ID', 1, Number.MAX_SAFE_INTEGER);
            const donor = this.findDonorById(numericDonorId);
            if (!donor) {
                throw new Error(`Donor ID #${numericDonorId} not found. Register the donor first.`);
            }

            const cleanUnits = parseWholeInt(units, 'Donated units', 1, 100);
            const cleanNotes = validateNonEmpty(notes, 'Donation notes');
            const cleanDate = donationDate ? validateNonEmpty(donationDate, 'Donation date') : todayIsoDate();

            const record = new DonationRecord(
                this.nextDonationId++,
                donor.id,
                donor.name,
                donor.bloodGroup,
                cleanUnits,
                cleanDate,
                cleanNotes
            );

            this.donationRecords.add(record);
            this.persist();
            return record;
        }

        getDonationRecords() {
            return this.donationRecords.toArray();
        }

        // -------------------- STATS, INSPECTOR & PERSISTENCE --------------------

        getBloodGroupCounts() {
            const counts = {};
            for (const group of VALID_BLOOD_GROUPS) {
                counts[group] = this.donorsByBloodGroup.get(group).size();
            }
            return counts;
        }

        getStats() {
            const counts = this.getBloodGroupCounts();
            const activeGroups = VALID_BLOOD_GROUPS.filter((g) => counts[g] > 0).length;
            const totalUnitsDonated = this.donationRecords
                .toArray()
                .reduce((sum, rec) => sum + rec.units, 0);

            return {
                totalDonors: this.donors.size(),
                pendingRequests: this.bloodRequests.size(),
                totalDonations: this.donationRecords.size(),
                fulfilledCount: this.fulfilledRequests.size(),
                activeBloodGroups: activeGroups,
                totalUnitsDonated
            };
        }

        getDataStructureSnapshot() {
            const hashMapBuckets = {};
            for (const group of VALID_BLOOD_GROUPS) {
                hashMapBuckets[group] = this.donorsByBloodGroup.get(group).toArray();
            }
            return {
                donorsArrayList: this.donors.toArray(),
                donorsHashMap: hashMapBuckets,
                requestsQueue: this.bloodRequests.toArray(),
                donationsArrayList: this.donationRecords.toArray()
            };
        }

        clearAllData() {
            this.donors.clear();
            this.initializeBloodGroups();
            this.bloodRequests.clear();
            this.donationRecords.clear();
            this.fulfilledRequests.clear();
            this.nextDonorId = 1;
            this.nextRequestId = 1;
            this.nextDonationId = 1;
            this.persist();
        }

        loadSampleData() {
            this.clearAllData();

            const d1 = this.registerDonor({ name: 'Ayesha Khan', age: 23, contactNumber: '+923001234567', bloodGroup: 'O-' });
            const d2 = this.registerDonor({ name: 'Bilal Ahmed', age: 28, contactNumber: '03129876543', bloodGroup: 'A+' });
            const d3 = this.registerDonor({ name: 'Sara Ali', age: 25, contactNumber: '+923334567890', bloodGroup: 'B+' });
            const d4 = this.registerDonor({ name: 'Usman Tariq', age: 31, contactNumber: '03451122334', bloodGroup: 'AB+' });
            const d5 = this.registerDonor({ name: 'Zainab Raza', age: 22, contactNumber: '03217788990', bloodGroup: 'O+' });
            const d6 = this.registerDonor({ name: 'Hamza Sheikh', age: 29, contactNumber: '+923015556677', bloodGroup: 'A-' });

            this.addBloodRequest({ patientName: 'Fatima Noor', hospital: 'Liaquat University Hospital', bloodGroup: 'A+', units: 2 });
            this.addBloodRequest({ patientName: 'Kamran Malik', hospital: 'Isra University Hospital', bloodGroup: 'O-', units: 1 });
            this.addBloodRequest({ patientName: 'Sadia Baloch', hospital: 'Civil Hospital Hyderabad', bloodGroup: 'AB+', units: 3 });

            this.addDonationRecord({ donorId: d1.id, units: 1, notes: 'Emergency whole-blood drive at HITMS', donationDate: '2026-10-10' });
            this.addDonationRecord({ donorId: d2.id, units: 2, notes: 'Scheduled blood bank replenishment', donationDate: '2026-10-12' });
            this.addDonationRecord({ donorId: d5.id, units: 1, notes: 'Voluntary donor camp contribution', donationDate: '2026-10-14' });

            void d3;
            void d4;
            void d6;
        }

        persist() {
            if (!this.autoPersist || !this.storage) {
                return;
            }
            try {
                const payload = {
                    nextDonorId: this.nextDonorId,
                    nextRequestId: this.nextRequestId,
                    nextDonationId: this.nextDonationId,
                    donors: this.donors.toArray().map((d) => d.toJSON()),
                    bloodRequests: this.bloodRequests.toArray().map((r) => r.toJSON()),
                    donationRecords: this.donationRecords.toArray().map((rec) => rec.toJSON()),
                    fulfilledRequests: this.fulfilledRequests.toArray()
                };
                this.storage.setItem(STORAGE_KEY, JSON.stringify(payload));
            } catch (_err) {
                // Ignore storage quota or private-browsing restrictions
            }
        }

        restoreFromStorage() {
            if (!this.storage) {
                return false;
            }
            try {
                const raw = this.storage.getItem(STORAGE_KEY);
                if (!raw) {
                    return false;
                }
                const data = JSON.parse(raw);
                this.donors.clear();
                this.initializeBloodGroups();
                this.bloodRequests.clear();
                this.donationRecords.clear();
                this.fulfilledRequests.clear();

                for (const d of (data.donors || [])) {
                    const donor = new Donor(d.id, d.name, d.age, d.contactNumber, d.bloodGroup);
                    this.donors.add(donor);
                    const bucket = this.donorsByBloodGroup.get(donor.bloodGroup);
                    if (bucket) {
                        bucket.add(donor);
                    }
                }

                for (const r of (data.bloodRequests || [])) {
                    this.bloodRequests.add(
                        new BloodRequest(r.requestId, r.patientName, r.hospital, r.bloodGroup, r.units, r.createdAt, r.remainingUnits)
                    );
                }

                for (const rec of (data.donationRecords || [])) {
                    this.donationRecords.add(
                        new DonationRecord(
                            rec.donationId,
                            rec.donorId,
                            rec.donorName,
                            rec.bloodGroup,
                            rec.units,
                            rec.donationDate,
                            rec.notes,
                            rec.recipientInfo || null
                        )
                    );
                }

                for (const f of (data.fulfilledRequests || [])) {
                    this.fulfilledRequests.add(f);
                }

                this.nextDonorId = Number(data.nextDonorId) || (this.donors.size() + 1);
                this.nextRequestId = Number(data.nextRequestId) || (this.bloodRequests.size() + 1);
                this.nextDonationId = Number(data.nextDonationId) || (this.donationRecords.size() + 1);
                return true;
            } catch (_err) {
                return false;
            }
        }
    }

    const exported = {
        VALID_BLOOD_GROUPS,
        COMPATIBILITY_MAP,
        BloodBankService
    };

    root.BDMS = root.BDMS || {};
    Object.assign(root.BDMS, exported);

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
})(typeof window !== 'undefined' ? window : globalThis);
