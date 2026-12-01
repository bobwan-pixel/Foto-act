const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, MessageFlags } = require('discord.js');
const { db, getSession, updateSession, audit, setting } = require('../database/db');
const { statsEmbed, statsButtons } = require('../services/statsView');
const { canApprove } = require('../services/permissions');

function detailsFor(id) {
  return db.prepare('SELECT * FROM warning_details WHERE session_id=? ORDER BY warning_number').all(id);
}
function canPublish(session) {
  if (!session || session.status === 'PUBLISHED' || session.status === 'CLOSED') return false;
  const data = JSON.parse(session.parsed_data_json);
  if (setting('min_level', process.env.MIN_LEVEL || '') === '') return false;
  if (!data.icName || data.icName === 'UNREADABLE' || data.level === null ||
      data.score === 'UNREADABLE' || data.story === 'UNKNOWN' || data.warnings === null) return false;
  const details = detailsFor(session.session_id);
  return details.length === session.warning_count &&
    details.every(x => x.warning_type?.trim() && x.action_taken?.trim());
}
async function refreshTable(interaction, session) {
  const data = JSON.parse(session.parsed_data_json);
  const details = detailsFor(session.session_id);
  const message = await interaction.channel.messages.fetch(session.table_message_id);
  await message.edit({
    embeds: [statsEmbed(data, details)],
    components: statsButtons(session.session_id, session.warning_count, session.warning_cursor, canPublish(session))
  });
}
function modalField(customId, label, value, style = TextInputStyle.Short, required = true) {
  return new ActionRowBuilder().addComponents(new TextInputBuilder()
    .setCustomId(customId).setLabel(label).setStyle(style).setRequired(required)
    .setMaxLength(style === TextInputStyle.Paragraph ? 500 : 100)
    .setValue(String(value ?? '').slice(0, style === TextInputStyle.Paragraph ? 500 : 100)));
}
async function handleInteraction(interaction) {
  if (interaction.isButton()) {
    const [prefix, action, sessionId] = interaction.customId.split(':');
    if (prefix !== 'stats') return;
    const session = getSession(sessionId);
    if (!session || session.status === 'PUBLISHED' || session.status === 'CLOSED') {
      return interaction.reply({ content: 'Sesi sudah tidak aktif.', flags: MessageFlags.Ephemeral });
    }
    if (session.user_id !== interaction.user.id && !canApprove(interaction.member)) {
      return interaction.reply({ content: 'Ini bukan sesi stats milik lo.', flags: MessageFlags.Ephemeral });
    }
    if (action === 'edit') {
      const data = JSON.parse(session.parsed_data_json);
      const modal = new ModalBuilder().setCustomId(`stats:edit-modal:${sessionId}`).setTitle('Edit OCR Stats')
        .addComponents(
          modalField('icName','Character Name',data.icName),
          modalField('level','Level',data.level ?? ''),
          modalField('score','Score',data.score),
          modalField('story','Story (ACCEPTED/ON/OFF)',data.story),
          modalField('warnings','Warnings / Warm count',data.warnings ?? '')
        );
      return interaction.showModal(modal);
    }
    if (action === 'warning') {
      const cursor = session.warning_cursor;
      const current = db.prepare('SELECT * FROM warning_details WHERE session_id=? AND warning_number=?').get(sessionId, cursor);
      const modal = new ModalBuilder().setCustomId(`stats:warning-modal:${sessionId}:${cursor}`).setTitle(`Warning ${cursor} of ${session.warning_count}`)
        .addComponents(
          modalField('type','Warning type',current?.warning_type || ''),
          modalField('action','Action taken',current?.action_taken || '',TextInputStyle.Paragraph)
        );
      return interaction.showModal(modal);
    }
    if (action === 'send') {
      if (!canPublish(session)) return interaction.reply({ content: 'Data belum lengkap. Lengkapi field OCR dan semua detail warning terlebih dahulu.', flags: MessageFlags.Ephemeral });
      const channelId = setting('result_channel_id', process.env.RESULT_CHANNEL_ID || '');
      const channel = channelId ? await interaction.guild.channels.fetch(channelId).catch(() => null) : null;
      if (!channel?.isTextBased()) return interaction.reply({ content: 'RESULT_CHANNEL_ID belum dikonfigurasi atau channel tidak ditemukan.', flags: MessageFlags.Ephemeral });
      const data = JSON.parse(session.parsed_data_json);
      const details = detailsFor(sessionId);
      const published = await channel.send({ embeds: [statsEmbed(data, details)] });
      updateSession(sessionId, { status: 'PUBLISHED', published_at: new Date().toISOString(), result_message_id: published.id });
      audit(interaction.user.id, 'STATS_PUBLISHED', session.user_id, { sessionId, channelId, resultMessageId: published.id });
      return interaction.update({ content: 'Hasil final berhasil diterbitkan.', embeds: [], components: [] });
    }
    if (action === 'close') {
      return interaction.reply({
        content: 'Yakin menutup sesi tanpa menerbitkan hasil?',
        components: [{ type: 1, components: [{ type: 2, style: 4, label: 'Konfirmasi Close', custom_id: `stats:close-confirm:${sessionId}` }] }],
        flags: MessageFlags.Ephemeral
      });
    }
    if (action === 'close-confirm') {
      updateSession(sessionId, { status: 'CLOSED', closed_at: new Date().toISOString() });
      audit(interaction.user.id, 'STATS_CLOSED', session.user_id, { sessionId });
      return interaction.update({ content: 'Sesi ditutup. Tidak ada hasil yang diterbitkan.', components: [] });
    }
  }
  if (interaction.isModalSubmit()) {
    const [prefix, action, sessionId, number] = interaction.customId.split(':');
    if (prefix !== 'stats') return;
    const session = getSession(sessionId);
    if (!session || session.user_id !== interaction.user.id || session.status === 'PUBLISHED' || session.status === 'CLOSED') {
      return interaction.reply({ content: 'Sesi tidak valid atau bukan milik lo.', flags: MessageFlags.Ephemeral });
    }
    if (action === 'edit-modal') {
      const data = JSON.parse(session.parsed_data_json);
      const rawLevel = interaction.fields.getTextInputValue('level').trim();
      const rawWarnings = interaction.fields.getTextInputValue('warnings').trim();
      data.icName = interaction.fields.getTextInputValue('icName').trim() || 'UNREADABLE';
      data.level = rawLevel !== '' && Number.isInteger(Number(rawLevel)) ? Number(rawLevel) : null;
      data.score = interaction.fields.getTextInputValue('score').trim() || 'UNREADABLE';
      data.story = interaction.fields.getTextInputValue('story').trim().toUpperCase() || 'UNKNOWN';
      data.warnings = rawWarnings !== '' && Number.isInteger(Number(rawWarnings)) ? Number(rawWarnings) : null;
      if (data.warnings !== null && data.warnings > 20) return interaction.reply({ content: 'Jumlah warning di atas batas aman 20. Periksa input OCR.', flags: MessageFlags.Ephemeral });
      data.icCheck = 'MANUALLY CONFIRMED';
      updateSession(sessionId, { parsed_data_json: JSON.stringify(data), warning_cursor: 1 });
      db.prepare('DELETE FROM warning_details WHERE session_id=?').run(sessionId);
      for (let i=1; i <= (data.warnings || 0); i++) db.prepare('INSERT INTO warning_details(session_id,warning_number) VALUES(?,?)').run(sessionId,i);
      const refreshed = getSession(sessionId);
      await interaction.reply({ content: 'Data diperbarui. UCP OCR tetap dipertahankan dari hasil awal.', flags: MessageFlags.Ephemeral });
      await refreshTable(interaction, refreshed);
      audit(interaction.user.id, 'STATS_EDITED', interaction.user.id, { sessionId });
      return;
    }
    if (action === 'warning-modal') {
      const warningNumber = Number(number);
      db.prepare(`INSERT INTO warning_details(session_id,warning_number,warning_type,action_taken,completed_at)
        VALUES(?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(session_id,warning_number) DO UPDATE SET
        warning_type=excluded.warning_type, action_taken=excluded.action_taken, completed_at=CURRENT_TIMESTAMP`)
        .run(sessionId, warningNumber, interaction.fields.getTextInputValue('type').trim(), interaction.fields.getTextInputValue('action').trim());
      const next = warningNumber < session.warning_count ? warningNumber + 1 : warningNumber;
      updateSession(sessionId, { warning_cursor: next });
      const refreshed = getSession(sessionId);
      await interaction.reply({ content: 'Klarifikasi tersimpan.', flags: MessageFlags.Ephemeral });
      await refreshTable(interaction, refreshed);
      audit(interaction.user.id, 'WARNING_DETAIL_SAVED', interaction.user.id, { sessionId, warningNumber });
    }
  }
}
module.exports = { handleInteraction };
