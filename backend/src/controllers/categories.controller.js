const { SCHOOLS } = require('../config/constants');

function getSchools(req, res) {
  res.json({ schools: SCHOOLS });
}

module.exports = { getSchools };
