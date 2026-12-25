(function (root) {
    'use strict';

    /**
     * Explicit ArrayList implementation mirroring java.util.ArrayList
     * used for storing master donor records and donation history.
     */
    class ArrayList {
        constructor(initialItems = []) {
            this._items = Array.isArray(initialItems) ? [...initialItems] : [];
        }

        add(item) {
            this._items.push(item);
            return true;
        }

        get(index) {
            if (index < 0 || index >= this._items.length) {
                throw new RangeError(`Index ${index} out of bounds for ArrayList of size ${this._items.length}`);
            }
            return this._items[index];
        }

        remove(item) {
            const idx = this._items.indexOf(item);
            if (idx === -1) {
                return false;
            }
            this._items.splice(idx, 1);
            return true;
        }

        find(predicate) {
            return this._items.find(predicate) || null;
        }

        filter(predicate) {
            return this._items.filter(predicate);
        }

        size() {
            return this._items.length;
        }

        isEmpty() {
            return this._items.length === 0;
        }

        clear() {
            this._items = [];
        }

        toArray() {
            return [...this._items];
        }

        [Symbol.iterator]() {
            return this._items[Symbol.iterator]();
        }
    }

    /**
     * Explicit HashMap implementation mirroring java.util.HashMap<String, ArrayList<Donor>>
     * for O(1) blood-group bucket lookup.
     */
    class HashMap {
        constructor() {
            this._buckets = Object.create(null);
        }

        put(key, value) {
            this._buckets[String(key)] = value;
        }

        get(key) {
            const k = String(key);
            return Object.prototype.hasOwnProperty.call(this._buckets, k)
                ? this._buckets[k]
                : null;
        }

        containsKey(key) {
            return Object.prototype.hasOwnProperty.call(this._buckets, String(key));
        }

        keys() {
            return Object.keys(this._buckets);
        }

        entries() {
            return Object.keys(this._buckets).map((k) => [k, this._buckets[k]]);
        }

        clear() {
            this._buckets = Object.create(null);
        }
    }

    class QueueNode {
        constructor(value) {
            this.value = value;
            this.next = null;
        }
    }

    /**
     * Explicit FIFO Queue implementation (LinkedList-backed)
     * mirroring java.util.Queue / java.util.LinkedList.
     */
    class Queue {
        constructor() {
            this._head = null;
            this._tail = null;
            this._size = 0;
        }

        /** Enqueue at the tail (Queue.add) */
        add(item) {
            const node = new QueueNode(item);
            if (this._tail === null) {
                this._head = node;
                this._tail = node;
            } else {
                this._tail.next = node;
                this._tail = node;
            }
            this._size += 1;
            return true;
        }

        /** Inspect the oldest item without removing it (Queue.peek) */
        peek() {
            return this._head ? this._head.value : null;
        }

        /** Remove and return the oldest item in FIFO order (Queue.poll) */
        poll() {
            if (!this._head) {
                return null;
            }
            const value = this._head.value;
            this._head = this._head.next;
            if (!this._head) {
                this._tail = null;
            }
            this._size -= 1;
            return value;
        }

        /** Remove a specific fulfilled item while preserving queue order */
        remove(target) {
            if (!this._head) {
                return false;
            }
            if (this._head.value === target) {
                this.poll();
                return true;
            }
            let prev = this._head;
            let curr = this._head.next;
            while (curr) {
                if (curr.value === target) {
                    prev.next = curr.next;
                    if (curr === this._tail) {
                        this._tail = prev;
                    }
                    this._size -= 1;
                    return true;
                }
                prev = curr;
                curr = curr.next;
            }
            return false;
        }

        find(predicate) {
            let curr = this._head;
            while (curr) {
                if (predicate(curr.value)) {
                    return curr.value;
                }
                curr = curr.next;
            }
            return null;
        }

        size() {
            return this._size;
        }

        isEmpty() {
            return this._size === 0;
        }

        clear() {
            this._head = null;
            this._tail = null;
            this._size = 0;
        }

        /** Non-destructive snapshot from HEAD to TAIL */
        toArray() {
            const result = [];
            let curr = this._head;
            while (curr) {
                result.push(curr.value);
                curr = curr.next;
            }
            return result;
        }

        [Symbol.iterator]() {
            return this.toArray()[Symbol.iterator]();
        }
    }

    // ==================== OOP MODEL CLASSES ====================

    class Donor {
        constructor(id, name, age, contactNumber, bloodGroup) {
            this.id = id;
            this.name = name;
            this.age = age;
            this.contactNumber = contactNumber;
            this.bloodGroup = bloodGroup;
        }

        toJSON() {
            return {
                id: this.id,
                name: this.name,
                age: this.age,
                contactNumber: this.contactNumber,
                bloodGroup: this.bloodGroup
            };
        }

        toString() {
            return `Donor ID: ${this.id} | Name: ${this.name} | Age: ${this.age} | Contact: ${this.contactNumber} | Blood Group: ${this.bloodGroup}`;
        }
    }

    class BloodRequest {
        constructor(requestId, patientName, hospital, bloodGroup, units, createdAt = null, remainingUnits = null) {
            this.requestId = requestId;
            this.patientName = patientName;
            this.hospital = hospital;
            this.bloodGroup = bloodGroup;
            this.units = units;
            this.remainingUnits = remainingUnits !== null && remainingUnits !== undefined ? remainingUnits : units;
            this.createdAt = createdAt || new Date().toISOString();
        }

        toJSON() {
            return {
                requestId: this.requestId,
                patientName: this.patientName,
                hospital: this.hospital,
                bloodGroup: this.bloodGroup,
                units: this.units,
                remainingUnits: this.remainingUnits,
                createdAt: this.createdAt
            };
        }

        toString() {
            return `Request ID: ${this.requestId} | Patient: ${this.patientName} | Hospital: ${this.hospital} | Required Group: ${this.bloodGroup} | Remaining/Total Units: ${this.remainingUnits}/${this.units}`;
        }
    }

    class DonationRecord {
        constructor(donationId, donorId, donorName, bloodGroup, units, donationDate, notes, recipientInfo = null) {
            this.donationId = donationId;
            this.donorId = donorId;
            this.donorName = donorName;
            this.bloodGroup = bloodGroup;
            this.units = units;
            this.donationDate = donationDate;
            this.notes = notes;
            this.recipientInfo = recipientInfo;
        }

        toJSON() {
            return {
                donationId: this.donationId,
                donorId: this.donorId,
                donorName: this.donorName,
                bloodGroup: this.bloodGroup,
                units: this.units,
                donationDate: this.donationDate,
                notes: this.notes,
                recipientInfo: this.recipientInfo
            };
        }

        toString() {
            const recipientPart = this.recipientInfo
                ? ` | Recipient: ${this.recipientInfo.patientName} (Req #${this.recipientInfo.requestId})`
                : '';
            return `Donation ID: ${this.donationId} | Donor ID: ${this.donorId} | Donor: ${this.donorName} | Blood Group: ${this.bloodGroup} | Units: ${this.units} | Date: ${this.donationDate}${recipientPart} | Notes: ${this.notes}`;
        }
    }

    const exported = {
        ArrayList,
        HashMap,
        Queue,
        Donor,
        BloodRequest,
        DonationRecord
    };

    root.BDMS = root.BDMS || {};
    Object.assign(root.BDMS, exported);

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
})(typeof window !== 'undefined' ? window : globalThis);
