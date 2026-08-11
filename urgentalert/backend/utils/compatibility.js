// ============================================================
// Blood Compatibility Engine
// Given the PATIENT's blood group, returns which DONOR blood
// groups are medically allowed to donate to them.
// ============================================================

const COMPATIBILITY_MAP = {
  'A+':  ['A+', 'A-', 'O+', 'O-'],
  'A-':  ['A-', 'O-'],
  'B+':  ['B+', 'B-', 'O+', 'O-'],
  'B-':  ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], // universal recipient
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+':  ['O+', 'O-'],
  'O-':  ['O-'], // universal recipient of only O-
};

function getCompatibleDonorGroups(patientBloodGroup) {
  const groups = COMPATIBILITY_MAP[patientBloodGroup];
  if (!groups) {
    throw new Error(`Unknown blood group: ${patientBloodGroup}`);
  }
  return groups;
}

module.exports = { getCompatibleDonorGroups, COMPATIBILITY_MAP };
