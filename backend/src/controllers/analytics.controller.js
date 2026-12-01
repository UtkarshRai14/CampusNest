const recommenderService = require('../services/recommender.service');
const HttpError = require('../utils/HttpError');
const { parseId } = require('../utils/validators');

async function getUserRecommendations(req, res) {
  const userId = parseId(req.params.userId, 'User id');
  if (userId !== req.user.id) {
    throw new HttpError(403, 'You can only view your own recommendations');
  }
  const recommendations = await recommenderService.getRecommendations(userId);
  return res.json({
    user_id: userId,
    recommendations,
    count: recommendations.length,
  });
}

module.exports = { getUserRecommendations };
