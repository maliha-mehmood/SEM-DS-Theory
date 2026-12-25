(function (root) {
    'use strict';

    const PROPOSAL_DATA = {
        institution: {
            university: 'Hyderabad Institute For Technology & Management Sciences',
            faculty: 'Faculty Of Computing And Emerging Technology',
            department: 'Department Of Computer Sciences And Related Studies',
            course: 'Data Structures Lab'
        },
        meta: {
            projectTitle: 'Blood Donor Management System',
            sectionBatch: 'CS-B',
            teamMembers: [
                { name: 'Hazim Khan', rollNumber: '25BSCS137' },
                { name: 'Humera Shakeel', rollNumber: '25BSCS161' },
                { name: 'Neha Nadeem', rollNumber: '25BSCS142' }
            ]
        },
        coreStructures: [
            {
                name: 'ArrayList',
                role: 'Master Storage',
                usage: 'Stores registered donor profiles and chronological donation records.'
            },
            {
                name: 'HashMap',
                role: 'O(1) Blood-Group Index',
                usage: 'Groups donors across A+, A-, B+, B-, AB+, AB-, O+, O- for rapid lookup.'
            },
            {
                name: 'Queue (FIFO)',
                role: 'Ordered Request Fulfillment',
                usage: 'Queues recipient blood requests and processes oldest arrivals first.'
            }
        ]
    };

    root.BDMS = root.BDMS || {};
    root.BDMS.PROPOSAL_DATA = PROPOSAL_DATA;

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { PROPOSAL_DATA };
    }
})(typeof window !== 'undefined' ? window : globalThis);
