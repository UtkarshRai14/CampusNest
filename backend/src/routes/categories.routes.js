const express = require('express');
const categoriesController = require('../controllers/categories.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/schools', asyncHandler(categoriesController.getSchools));

module.exports = router;
