const { CATEGORIES, SCHOOLS } = require('../config/constants');

function getCategories(req, res) {
  res.json({ categories: CATEGORIES });
}

function getSchools(req, res) {
  res.json({ schools: SCHOOLS });
}

module.exports = { getCategories, getSchools };
