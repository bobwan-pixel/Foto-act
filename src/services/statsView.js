const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { setting } = require('../database/db');

function statusFor(data) {
  const minLevelRaw = setting('min_level', process.env.MIN_LEVEL || '');
  const minLevel = minLevelRaw === '' ? null : Number(minLevelRaw);
  const levelCheck = data.level === null || minLevel === null ? 'REVIEW' : data.level >= minLevel ? 'PASS' : 'FAIL';
  const storyCheck = data.story === 'UNKNOWN' ? 'REVIEW' : ['ACCEPTED','ON'].includes(data.story) ? 'PASS' : 'FAIL';
  const warningCheck = data.warnings === null ? 'NEEDS DETAILS' : data.warnings === 0 ? 'CLEAR' : 'NEEDS DETAILS';
  const overall = [levelCheck, storyCheck].includes('FAIL') ? 'REVIEW REQUIRED' : 'WAITING FOR CONFIRMATION';
  return { levelCheck, storyCheck, warningCheck, overall };
}
function statsEmbed(data, warningDetails = []) {
  const checks = statusFor(data);
  const hideUcp = String(setting('privacy_hide_ucp', process.env.PRIVACY_HIDE_UCP || 'true')) === 'true';
  const ucp = hideUcp && data.ucp !== 'UNREADABLE' ? '[HIDDEN]' : data.ucp;
  const embed = new EmbedBuilder().setColor(0x263746)
    .setTitle('CARTEL DE JUAREZ | MEMBER STATS CHECK')
    .addFields(
      { name: 'IN CHARACTER', value: `Character Name : ${data.icName || 'UNREADABLE'}` },
      { name: 'OUT OF CHARACTER', value: `UCP : ${ucp || 'UNREADABLE'}\nLevel : ${data.level ?? 'UNREADABLE'}\nScore : ${data.score || 'UNREADABLE'}\nStory : ${data.story || 'UNKNOWN'}\nWarnings/Warm : ${data.warnings ?? 'UNREADABLE'}` },
      { name: 'VERIFICATION', value: `IC Name Check : ${data.icCheck || 'NOT VERIFIED'}\nLevel Check : ${checks.levelCheck}\nStory Check : ${checks.storyCheck}\nWarning Check : ${checks.warningCheck}\nOverall Status : ${checks.overall}` }
    )
    .setFooter({ text: 'OCR result. Verify unreadable or uncertain fields before publishing.' });
  if (data.registerDate && data.registerDate !== 'UNREADABLE') embed.addFields({ name: 'REGISTER DATE', value: data.registerDate });
  if (warningDetails.length) {
    const lines = warningDetails.map(x => `${x.warning_number}. ${x.warning_type || '[Not filled]'} | ${x.action_taken || '[Not filled]'}`);
    embed.addFields({ name: 'WARNING / WARM DETAILS', value: lines.join('\n').slice(0, 1024) });
  }
  return embed;
}
function statsButtons(sessionId, warningCount, warningCursor, canSend) {
  const rows = [];
  const main = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`stats:edit:${sessionId}`).setLabel('Edit').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`stats:warning:${sessionId}`).setLabel(warningCount > 0 ? `Isi Warning (${warningCursor}/${warningCount})` : 'Warning Clear').setStyle(ButtonStyle.Primary).setDisabled(warningCount === 0),
    new ButtonBuilder().setCustomId(`stats:send:${sessionId}`).setLabel('Kirim').setStyle(ButtonStyle.Success).setDisabled(!canSend),
    new ButtonBuilder().setCustomId(`stats:close:${sessionId}`).setLabel('Close').setStyle(ButtonStyle.Danger)
  );
  rows.push(main);
  return rows;
}
module.exports = { statsEmbed, statsButtons, statusFor };
