-- ============================================================
-- UrgentAlert Database Schema (PostgreSQL)
-- ============================================================

DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS request_status_log CASCADE;
DROP TABLE IF EXISTS blood_requests CASCADE;
DROP TABLE IF EXISTS blood_bank_stock CASCADE;
DROP TABLE IF EXISTS blood_banks CASCADE;
DROP TABLE IF EXISTS donors CASCADE;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------
-- Donors
-- ---------------------------------------------
CREATE TABLE donors (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- personal details
    name                VARCHAR(120) NOT NULL,
    age                 INT,
    gender              VARCHAR(10) CHECK (gender IN ('Male','Female','Other')),
    blood_group         VARCHAR(3)  NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),

    -- contact
    phone               VARCHAR(15) NOT NULL UNIQUE,
    alternate_phone     VARCHAR(15),
    email               VARCHAR(150),

    -- location
    latitude            DOUBLE PRECISION NOT NULL,
    longitude           DOUBLE PRECISION NOT NULL,
    area                VARCHAR(120),
    city                VARCHAR(120),
    district            VARCHAR(120),
    state               VARCHAR(120),
    pincode             VARCHAR(10),

    -- donation status
    is_available        BOOLEAN DEFAULT TRUE,
    last_donated_at      DATE,
    travel_radius_km    INT DEFAULT 10,           -- 5 / 10 / 20 / 9999 (anywhere)

    -- basic health
    weight_kg           NUMERIC(5,2),
    is_healthy           BOOLEAN DEFAULT TRUE,
    illness              VARCHAR(30) DEFAULT 'None' CHECK (illness IN ('None','Diabetes','Heart Disease','Other')),

    -- notification preferences
    notify_sms           BOOLEAN DEFAULT TRUE,
    notify_push          BOOLEAN DEFAULT TRUE,
    notify_whatsapp      BOOLEAN DEFAULT FALSE,
    fcm_token             TEXT,                      -- Firebase Cloud Messaging push token (browser/device)

    -- privacy
    consent_given        BOOLEAN DEFAULT FALSE,

    -- lifetime stats
    total_requests_received  INT DEFAULT 0,
    total_donations_completed INT DEFAULT 0,

    created_at          TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_donors_blood_group ON donors(blood_group);
CREATE INDEX idx_donors_available ON donors(is_available);

-- ---------------------------------------------
-- Blood Banks
-- ---------------------------------------------
CREATE TABLE blood_banks (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(150) NOT NULL,
    city        VARCHAR(100) NOT NULL,
    latitude    DOUBLE PRECISION NOT NULL,
    longitude   DOUBLE PRECISION NOT NULL,
    phone       VARCHAR(15)
);

CREATE TABLE blood_bank_stock (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    blood_bank_id   UUID REFERENCES blood_banks(id) ON DELETE CASCADE,
    blood_group     VARCHAR(3) NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    units_available INT NOT NULL DEFAULT 0,
    UNIQUE(blood_bank_id, blood_group)
);

-- ---------------------------------------------
-- Blood Requests (the core entity)
-- ---------------------------------------------
CREATE TABLE blood_requests (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_code        VARCHAR(20) UNIQUE NOT NULL,     -- e.g. REQ-2026-1001

    -- patient details
    patient_name        VARCHAR(120) NOT NULL,
    patient_age          INT,
    patient_gender       VARCHAR(10) CHECK (patient_gender IN ('Male','Female','Other')),
    blood_group         VARCHAR(3) NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    units_needed        INT NOT NULL DEFAULT 1,
    emergency_type       VARCHAR(30) DEFAULT 'Other' CHECK (emergency_type IN ('Accident','Surgery','Delivery','ICU','Other')),

    -- hospital details
    hospital_name       VARCHAR(150) NOT NULL,
    ward_number          VARCHAR(30),
    doctor_name          VARCHAR(120),
    latitude            DOUBLE PRECISION NOT NULL,
    longitude           DOUBLE PRECISION NOT NULL,
    area                VARCHAR(120),
    district            VARCHAR(120),
    state               VARCHAR(120),

    -- requester details
    requester_name       VARCHAR(120),
    relationship          VARCHAR(30),
    contact_phone       VARCHAR(15) NOT NULL,
    alternate_phone       VARCHAR(15),

    priority            VARCHAR(10) NOT NULL DEFAULT 'Critical' CHECK (priority IN ('Critical','High','Normal')),

    status              VARCHAR(20) NOT NULL DEFAULT 'Urgent Need'
                         CHECK (status IN (
                             'Urgent Need', 'Donor Found', 'Blood Secured', 'Donor Secured',
                             'Closed', 'Searching Blood Banks', 'Unfulfilled'
                         )),

    search_radius_km    INT NOT NULL DEFAULT 5,          -- auto-expands: 5 -> 10 -> 20 -> city-wide
    units_secured       INT NOT NULL DEFAULT 0,          -- units arranged so far (multi-donor support)
    accepted_donor_id   UUID REFERENCES donors(id),      -- primary donor used for live tracking
    volunteer_lat       DOUBLE PRECISION,                 -- live tracking position
    volunteer_lng       DOUBLE PRECISION,

    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_requests_status ON blood_requests(status);

-- ---------------------------------------------
-- Notifications sent to donors for a request
-- ---------------------------------------------
CREATE TABLE notifications (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id      UUID REFERENCES blood_requests(id) ON DELETE CASCADE,
    donor_id        UUID REFERENCES donors(id) ON DELETE CASCADE,
    distance_km     DOUBLE PRECISION NOT NULL,
    status          VARCHAR(15) NOT NULL DEFAULT 'Sent'
                    CHECK (status IN ('Sent','Accepted','Declined','Expired','Cancelled')),
    sent_at         TIMESTAMP DEFAULT NOW(),
    responded_at    TIMESTAMP
);

CREATE INDEX idx_notifications_request ON notifications(request_id);
CREATE INDEX idx_notifications_donor ON notifications(donor_id);

-- ---------------------------------------------
-- Status history log (for audit / activity feed)
-- ---------------------------------------------
CREATE TABLE request_status_log (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id  UUID REFERENCES blood_requests(id) ON DELETE CASCADE,
    status      VARCHAR(30) NOT NULL,
    note        VARCHAR(255),
    created_at  TIMESTAMP DEFAULT NOW()
);

-- ---------------------------------------------
-- Seed data: a few donors + blood banks around Kovilpatti
-- ---------------------------------------------
INSERT INTO donors (name, age, gender, phone, blood_group, latitude, longitude, area, city, district, state, is_available, travel_radius_km, last_donated_at, consent_given) VALUES
('Priya',   26, 'Female', '9000000001', 'A+', 9.1745, 77.8770, 'Bus Stand Area', 'Kovilpatti', 'Thoothukudi', 'Tamil Nadu', TRUE, 10, NULL, TRUE),
('Arun',    31, 'Male',   '9000000002', 'O+', 9.1760, 77.8790, 'Kamarajar Nagar', 'Kovilpatti', 'Thoothukudi', 'Tamil Nadu', TRUE, 10, NULL, TRUE),
('Manoj',   24, 'Male',   '9000000003', 'B+', 9.1750, 77.8800, 'VOC Nagar', 'Kovilpatti', 'Thoothukudi', 'Tamil Nadu', TRUE, 5, '2026-06-01', TRUE),
('Rahul',   29, 'Male',   '9000000004', 'O-', 9.2600, 77.9200, 'Ettayapuram Road', 'Kovilpatti', 'Thoothukudi', 'Tamil Nadu', TRUE, 20, NULL, TRUE),
('Karthik', 35, 'Male',   '9000000005', 'A-', 9.1900, 77.9000, 'Pandiyan Nagar', 'Kovilpatti', 'Thoothukudi', 'Tamil Nadu', FALSE, 10, '2026-07-20', TRUE);

INSERT INTO blood_banks (name, city, latitude, longitude, phone) VALUES
('Government Blood Bank, Kovilpatti', 'Kovilpatti', 9.1700, 77.8700, '04632-222222'),
('Rotary Blood Centre, Kovilpatti',    'Kovilpatti', 9.1800, 77.8850, '04632-333333'),
('Regional Blood Bank, Tirunelveli',   'Tirunelveli', 8.7139, 77.7567, '0462-444444');

INSERT INTO blood_bank_stock (blood_bank_id, blood_group, units_available)
SELECT id, 'A+', 4 FROM blood_banks WHERE name = 'Government Blood Bank, Kovilpatti';
INSERT INTO blood_bank_stock (blood_bank_id, blood_group, units_available)
SELECT id, 'O+', 6 FROM blood_banks WHERE name = 'Government Blood Bank, Kovilpatti';
INSERT INTO blood_bank_stock (blood_bank_id, blood_group, units_available)
SELECT id, 'A+', 18 FROM blood_banks WHERE name = 'Regional Blood Bank, Tirunelveli';
INSERT INTO blood_bank_stock (blood_bank_id, blood_group, units_available)
SELECT id, 'B+', 10 FROM blood_banks WHERE name = 'Regional Blood Bank, Tirunelveli';
