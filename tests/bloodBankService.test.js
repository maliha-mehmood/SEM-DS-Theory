'use strict';

const assert = require('node:assert');
const { describe, it } = require('node:test');

const { PROPOSAL_DATA } = require('../js/proposalData');
const { ArrayList, HashMap, Queue } = require('../js/dataStructures');
const { VALID_BLOOD_GROUPS, BloodBankService } = require('../js/bloodBankService');

describe('Cover Page Metadata Completeness', () => {
    it('contains university, department, course, project title, all 3 team members, and 3 core structures without submission date', () => {
        assert.strictEqual(
            PROPOSAL_DATA.institution.university,
            'Hyderabad Institute For Technology & Management Sciences'
        );
        assert.strictEqual(
            PROPOSAL_DATA.institution.department,
            'Department Of Computer Sciences And Related Studies'
        );
        assert.strictEqual(PROPOSAL_DATA.institution.course, 'Data Structures Lab');
        assert.strictEqual(PROPOSAL_DATA.meta.projectTitle, 'Blood Donor Management System');
        assert.strictEqual(PROPOSAL_DATA.meta.sectionBatch, 'CS-B');
        assert.strictEqual(PROPOSAL_DATA.meta.dateOfSubmission, undefined);
        assert.strictEqual(PROPOSAL_DATA.meta.teamMembers.length, 3);
        assert.strictEqual(PROPOSAL_DATA.coreStructures.length, 3);
    });
});

describe('Core Data Structures (ArrayList, HashMap, Queue)', () => {
    it('supports ArrayList add, get, remove, and size', () => {
        const list = new ArrayList();
        list.add('A');
        list.add('B');
        assert.strictEqual(list.size(), 2);
        assert.strictEqual(list.get(0), 'A');
        assert.strictEqual(list.remove('A'), true);
        assert.strictEqual(list.size(), 1);
        assert.strictEqual(list.get(0), 'B');
    });

    it('supports HashMap put, get, and containsKey', () => {
        const map = new HashMap();
        map.put('O-', ['Donor1']);
        assert.strictEqual(map.containsKey('O-'), true);
        assert.deepStrictEqual(map.get('O-'), ['Donor1']);
        assert.strictEqual(map.get('AB+'), null);
    });

    it('enforces strict FIFO behavior on Queue (add, peek, poll, remove)', () => {
        const q = new Queue();
        assert.strictEqual(q.isEmpty(), true);
        q.add('First');
        q.add('Second');
        q.add('Third');
        assert.strictEqual(q.size(), 3);
        assert.strictEqual(q.peek(), 'First');
        assert.strictEqual(q.remove('Second'), true);
        assert.deepStrictEqual(q.toArray(), ['First', 'Third']);
        assert.strictEqual(q.poll(), 'First');
        assert.strictEqual(q.poll(), 'Third');
        assert.strictEqual(q.poll(), null);
        assert.strictEqual(q.isEmpty(), true);
    });
});

describe('BloodBankService Core & Admin Completion Criteria', () => {
    it('registers donors across all valid blood groups into ArrayList and HashMap', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        for (let i = 0; i < VALID_BLOOD_GROUPS.length; i += 1) {
            service.registerDonor({
                name: `Donor ${i + 1}`,
                age: 20 + i,
                contactNumber: `0300123456${i}`,
                bloodGroup: VALID_BLOOD_GROUPS[i]
            });
        }
        assert.strictEqual(service.getAllDonors().length, 8);
        for (const group of VALID_BLOOD_GROUPS) {
            assert.strictEqual(service.searchDonorsByBloodGroup(group).length, 1);
        }
    });

    it('rejects missing or invalid input values', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        assert.throws(
            () => service.registerDonor({ name: '   ', age: 25, contactNumber: '03001234567', bloodGroup: 'A+' }),
            /cannot be empty/
        );
        assert.throws(
            () => service.registerDonor({ name: 'Ali', age: 17, contactNumber: '03001234567', bloodGroup: 'A+' }),
            /between 18 and 100/
        );
        assert.throws(
            () => service.registerDonor({ name: 'Ali', age: 25, contactNumber: '12345', bloodGroup: 'A+' }),
            /valid contact number/
        );
        assert.throws(
            () => service.registerDonor({ name: 'Ali', age: 25, contactNumber: '03001234567', bloodGroup: 'X+' }),
            /Invalid blood group/
        );
        assert.throws(
            () => service.addBloodRequest({ patientName: 'Pat', hospital: 'Hosp', bloodGroup: 'O+', units: 0 }),
            /between 1 and 100/
        );
    });

    it('blocks admin donation completion when blood group is incompatible, units exceed needed, or screening is unchecked', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        const incompatibleDonor = service.registerDonor({
            name: 'Type AB Donor',
            age: 26,
            contactNumber: '03001112233',
            bloodGroup: 'AB+'
        });
        const compatibleDonor = service.registerDonor({
            name: 'Type O- Donor',
            age: 28,
            contactNumber: '03004445566',
            bloodGroup: 'O-'
        });
        const req = service.addBloodRequest({
            patientName: 'Recipient One',
            hospital: 'HITMS Clinic',
            bloodGroup: 'O-',
            units: 2
        });

        // Incompatible blood group (AB+ -> O-)
        const badGroupEval = service.evaluateDonationCompletion({
            requestId: req.requestId,
            donorId: incompatibleDonor.id,
            units: 1,
            medicalVerified: true
        });
        assert.strictEqual(badGroupEval.checks.bloodGroupCompatible.passed, false);
        assert.strictEqual(badGroupEval.allPassed, false);
        assert.throws(
            () => service.completeDonationProcess({
                requestId: req.requestId,
                donorId: incompatibleDonor.id,
                units: 1,
                medicalVerified: true
            }),
            /Cannot complete donation process/
        );

        // Units exceed needed (3 > 2)
        const badUnitsEval = service.evaluateDonationCompletion({
            requestId: req.requestId,
            donorId: compatibleDonor.id,
            units: 3,
            medicalVerified: true
        });
        assert.strictEqual(badUnitsEval.checks.unitsNeededValid.passed, false);
        assert.strictEqual(badUnitsEval.allPassed, false);

        // Screening unchecked
        const unverifiedEval = service.evaluateDonationCompletion({
            requestId: req.requestId,
            donorId: compatibleDonor.id,
            units: 1,
            medicalVerified: false
        });
        assert.strictEqual(unverifiedEval.checks.medicalVerified.passed, false);
        assert.strictEqual(unverifiedEval.allPassed, false);
    });

    it('completes admin donation process in partial and full stages when all checks pass', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        const donor = service.registerDonor({
            name: 'Universal Donor',
            age: 24,
            contactNumber: '+923001234567',
            bloodGroup: 'O-'
        });
        const req = service.addBloodRequest({
            patientName: 'Patient A',
            hospital: 'City Hospital',
            bloodGroup: 'A+',
            units: 2
        });

        // Step 1: Donate 1 of 2 needed units -> request stays in queue with 1 remaining
        const partial = service.completeDonationProcess({
            requestId: req.requestId,
            donorId: donor.id,
            units: 1,
            notes: 'First unit cross-matched',
            medicalVerified: true
        });
        assert.strictEqual(partial.requestFulfilled, false);
        assert.strictEqual(partial.request.remainingUnits, 1);
        assert.strictEqual(service.getPendingRequests().length, 1);
        assert.strictEqual(service.getDonationRecords().length, 1);

        // Step 2: Donate final 1 unit -> request is fulfilled and removed from queue
        const full = service.completeDonationProcess({
            requestId: req.requestId,
            donorId: donor.id,
            units: 1,
            notes: 'Second unit completed',
            medicalVerified: true
        });
        assert.strictEqual(full.requestFulfilled, true);
        assert.strictEqual(full.request.remainingUnits, 0);
        assert.strictEqual(service.getPendingRequests().length, 0);
        assert.strictEqual(service.getDonationRecords().length, 2);
        assert.strictEqual(service.getFulfilledRequests().length, 1);
        assert.strictEqual(full.donationRecord.recipientInfo.patientName, 'Patient A');
    });

    it('verifies worldwide ABO/Rh donor and recipient compatibility mappings', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        // O- donates to all 8 groups, accepts only O-
        assert.strictEqual(service.getCanDonateToGroups('O-').length, 8);
        assert.deepStrictEqual(service.getCompatibleDonorGroups('O-'), ['O-']);
        // AB+ accepts all 8 groups, donates only to AB+
        assert.strictEqual(service.getCompatibleDonorGroups('AB+').length, 8);
        assert.deepStrictEqual(service.getCanDonateToGroups('AB+'), ['AB+']);
        // A- accepts O-, A- and donates to A+, A-, AB+, AB-
        assert.deepStrictEqual(service.getCompatibleDonorGroups('A-'), ['O-', 'A-']);
        assert.deepStrictEqual(service.getCanDonateToGroups('A-'), ['A+', 'A-', 'AB+', 'AB-']);
    });

    it('updates donor blood group (re-indexing HashMap) and processes FIFO queue', () => {
        const service = new BloodBankService({ autoPersist: false, storage: null });
        const donor = service.registerDonor({
            name: 'Hina',
            age: 22,
            contactNumber: '03112223344',
            bloodGroup: 'A+'
        });

        service.updateDonor(donor.id, {
            name: 'Hina Updated',
            age: 23,
            contactNumber: '+923112223344',
            bloodGroup: 'B+'
        });

        assert.strictEqual(service.searchDonorsByBloodGroup('A+').length, 0);
        assert.strictEqual(service.searchDonorsByBloodGroup('B+').length, 1);

        const r1 = service.addBloodRequest({ patientName: 'First', hospital: 'H1', bloodGroup: 'B+', units: 1 });
        const r2 = service.addBloodRequest({ patientName: 'Second', hospital: 'H2', bloodGroup: 'B+', units: 1 });

        assert.strictEqual(service.peekNextRequest().request.requestId, r1.requestId);
        assert.strictEqual(service.processNextRequest().processedRequest.requestId, r1.requestId);
        assert.strictEqual(service.processNextRequest().processedRequest.requestId, r2.requestId);
    });
});
