const crypto = require('node:crypto');
const { EmbedBuilder } = require('discord.js');
const { db, setting, saveSetting, audit, getSession } = require('../database/db');
const { checkName } = require('../services/nameCheck');
const { recognize } = require('../services/ocrService');
const { parseStats } = require('../services/statsParser');
const { statsEmbed, statsButtons } = require('../services/statsView');
const { isDev, canApprove, isJuarez, hasApprove, managedRoleIds } = require('../services/permissions');

const prefix = process.env.COMMAND_PREFIX || '!';
const usage = (cmd) => `Format: ${prefix}${cmd}`;
function roleIdList(text) {
  return [...text.matchAll(/<@&?(\d{15,22})>/g)].map(x => x[1]);
}
function memberIdList(text) {
  return [...text.matchAll(/<@!?(\d{15,22})>/g)].map(x => x[1]);
}
async function safeReply(message, content) {
  return message.reply({ content, allowedMentions: { repliedUser: false } });
}
async function command(message) {
  if (message.author.bot || !message.guild || !message.content.startsWith(prefix)) return;
  if (process.env.GUILD_ID && message.guild.id !== process.env.GUILD_ID) return;
  const [cmd, ...args] = message.content.slice(prefix.length).trim().split(/\s+/);
  const name = (cmd || '').toLowerCase();
  const rest = message.content.slice(prefix.length + name.length).trim();

  if (name === 'help') {
    return safeReply(message, [
      '**JUAREZ BOT COMMANDS**',
      '`!cekic <UCP> | <Nama_Karakter>` - cek nama IC',
      '`!overrideic @anggota PASS / MATCH | alasan` - staff override dengan audit log',
      '`!stats` + lampiran screenshot - OCR di thread sendiri (role APPROVE)',
      '`!approve @anggota` - memberikan role APPROVE (staff terkonfigurasi)',
      '`!addrole @anggota @role` / `!tbrole @anggota @role` - kelola whitelist (role faction)',
      '`!config` - lihat konfigurasi non-rahasia (DEV)',
      'Setup: !setdevrole, !setreviewerrole, !setleaderrole, !setjuarezrole, !setapproverole, !setapprovers, !setmanagedroles, !setresultchannel, !setminlevel, !setnamemode'
    ].join('\n'));
  }

  if (name === 'cekic') {
    const parts = rest.split('|').map(x => x.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) return safeReply(message, usage('cekic <UCP> | <Nama_Karakter>'));
    const [ucp, icName] = parts;
    if (ucp.length > 32 || icName.length > 48) return safeReply(message, 'UCP atau nama karakter terlalu panjang.');
    const result = checkName(icName);
    db.prepare('INSERT INTO ic_checks(user_id,ucp,ic_name,result,reason) VALUES(?,?,?,?,?)')
      .run(message.author.id, ucp, icName, result.result, result.reason);
    db.prepare(`INSERT INTO users(discord_user_id,ucp,ic_name) VALUES(?,?,?)
      ON CONFLICT(discord_user_id) DO UPDATE SET ucp=excluded.ucp,ic_name=excluded.ic_name`)
      .run(message.author.id, ucp, icName);
    audit(message.author.id, 'IC_NAME_CHECK', message.author.id, { ucp, icName, result: result.result });
    const embed = new EmbedBuilder().setColor(result.result === 'PASS / MATCH' ? 0x27834a : 0xc28b32)
      .setTitle('CARTEL DE JUAREZ | IC NAME CHECK')
      .addFields(
        { name: 'UCP', value: ucp, inline: true },
        { name: 'IC NAME', value: icName, inline: true },
        { name: 'RESULT', value: result.result },
        { name: 'BASIS', value: result.reason }
      ).setFooter({ text: 'RP fictional-name rules only. NEEDS REVIEW is not a rejection.' });
    return message.channel.send({ embeds: [embed] });
  }

  if (name === 'overrideic') {
    if (!canApprove(message.member)) return safeReply(message, 'Akses ditolak. Hanya staff yang diizinkan dapat melakukan override.');
    const targetId = memberIdList(rest)[0];
    if (!targetId) return safeReply(message, usage('overrideic @anggota PASS / MATCH | alasan'));
    const remaining = rest.replace(/<@!?[0-9]{15,22}>/, '').trim();
    const parts = remaining.split('|').map(x => x.trim());
    const allowed = ['PASS / MATCH','NOT MATCH','NEEDS REVIEW'];
    const result = allowed.find(x => x.toLowerCase() === (parts[0] || '').toLowerCase());
    const reason = parts.slice(1).join(' | ');
    if (!result || !reason || reason.length < 5) return safeReply(message, usage('overrideic @anggota PASS / MATCH | alasan minimal 5 karakter'));
    const latest = db.prepare('SELECT id FROM ic_checks WHERE user_id=? ORDER BY id DESC LIMIT 1').get(targetId);
    if (!latest) return safeReply(message, 'Belum ada hasil !cekic untuk anggota tersebut.');
    db.prepare('UPDATE ic_checks SET result=?,reason=?,override_by=? WHERE id=?').run(result, 'STAFF OVERRIDE: ' + reason, message.author.id, latest.id);
    audit(message.author.id, 'IC_NAME_OVERRIDE', targetId, { checkId: latest.id, result, reason });
    return safeReply(message, `Hasil IC check terbaru untuk <@!${targetId}> diubah menjadi **${result}**. Alasan dicatat di audit log.`);
  }

  if (name === 'stats') {
    if (!hasApprove(message.member)) return safeReply(message, 'Akses ditolak. Minta DEV/LEADER/REVIEWER menjalankan !approve terlebih dahulu.');
    if (!message.channel.isThread()) return safeReply(message, 'Buat thread sendiri di channel Juarez, lalu kirim !stats beserta screenshot dalam pesan yang sama.');
    if (message.channel.ownerId && message.channel.ownerId !== message.author.id) {
      return safeReply(message, 'Thread ini bukan thread yang lo buat. Buat thread sendiri untuk mengirim stats.');
    }
    if (!message.attachments.size) return safeReply(message, 'Lampirkan screenshot stats pada pesan !stats yang sama.');
    const timeoutMs = Math.max(5, Number(setting('session_timeout_minutes', process.env.SESSION_TIMEOUT_MINUTES || 30))) * 60 * 1000;
    const cutoff = new Date(Date.now() - timeoutMs).toISOString();
    db.prepare("UPDATE stats_sessions SET status='CLOSED',closed_at=CURRENT_TIMESTAMP WHERE user_id=? AND status NOT IN ('PUBLISHED','CLOSED') AND created_at < ?")
      .run(message.author.id, cutoff);
    const active = db.prepare("SELECT session_id FROM stats_sessions WHERE user_id=? AND status NOT IN ('PUBLISHED','CLOSED')").get(message.author.id);
    if (active) return safeReply(message, 'Lo masih punya sesi stats aktif. Selesaikan atau Close sesi sebelumnya.');
    const attachment = message.attachments.find(a => /^image\/(png|jpe?g|webp)$/i.test(a.contentType || '') || /\.(png|jpe?g|webp)$/i.test(a.name || ''));
    if (!attachment || attachment.size > 8 * 1024 * 1024) return safeReply(message, 'Gunakan PNG/JPG/WEBP maksimal 8 MB.');
    await message.channel.sendTyping();
    const status = await message.reply('Screenshot diterima. OCR sedang membaca data...');
    try {
      const response = await fetch(attachment.url);
      if (!response.ok) throw new Error('Gagal mengunduh attachment.');
      const buffer = Buffer.from(await response.arrayBuffer());
      const text = await recognize(buffer);
      const data = parseStats(text);
      if (data.warnings !== null && data.warnings > 20) {
        await status.edit('OCR mendeteksi lebih dari 20 warning/warm. Batas otomatis adalah 20; minta reviewer memeriksa screenshot dan koreksi secara manual.');
        return;
      }
      const previous = db.prepare('SELECT * FROM ic_checks WHERE user_id=? ORDER BY id DESC LIMIT 1').get(message.author.id);
      data.icCheck = previous
        ? (previous.ic_name.toLowerCase().replace(/[_ -]/g,'') === String(data.icName).toLowerCase().replace(/[_ -]/g,'') ? previous.result : 'MISMATCH / REVIEW')
        : 'NOT VERIFIED';
      const sessionId = crypto.randomUUID();
      const warningCount = Math.min(Math.max(data.warnings || 0, 0), 20);
      db.prepare(`INSERT INTO stats_sessions(session_id,user_id,thread_id,screenshot_message_id,parsed_data_json,status,warning_count)
        VALUES(?,?,?,?,?,'OCR_DONE',?)`)
        .run(sessionId, message.author.id, message.channel.id, message.id, JSON.stringify(data), warningCount);
      for (let i=1; i<=warningCount; i++) db.prepare('INSERT INTO warning_details(session_id,warning_number) VALUES(?,?)').run(sessionId,i);
      const table = await message.channel.send({
        embeds: [statsEmbed(data)],
        components: statsButtons(sessionId, warningCount, 1, false)
      });
      db.prepare('UPDATE stats_sessions SET table_message_id=? WHERE session_id=?').run(table.id, sessionId);
      audit(message.author.id, 'STATS_OCR_COMPLETED', message.author.id, { sessionId, warningCount });
      await status.edit('OCR selesai. Periksa tabel, edit field yang salah, dan isi klarifikasi warning jika ada.');
    } catch (error) {
      console.error('OCR error:', error.message);
      await status.edit('OCR gagal memproses screenshot. Coba gambar yang lebih jelas. Detail error disimpan di log server tanpa membocorkan token.');
    }
    return;
  }

  if (name === 'approve') {
    if (!canApprove(message.member)) return safeReply(message, 'Akses ditolak. Hanya DEV/LEADER/REVIEWER/approver terkonfigurasi yang boleh approve.');
    const targetId = memberIdList(rest)[0];
    if (!targetId) return safeReply(message, usage('approve @anggota'));
    const roleId = setting('approve_role_id', process.env.APPROVE_ROLE_ID || '');
    if (!roleId) return safeReply(message, 'APPROVE_ROLE_ID belum diatur. DEV harus menjalankan !setapproverole @role.');
    const target = await message.guild.members.fetch(targetId).catch(() => null);
    const role = await message.guild.roles.fetch(roleId).catch(() => null);
    if (!target || !role) return safeReply(message, 'Target member atau role APPROVE tidak ditemukan.');
    if (target.roles.cache.has(roleId)) return safeReply(message, 'Member sudah memiliki role APPROVE.');
    if (!message.guild.members.me.permissions.has('ManageRoles') || message.guild.members.me.roles.highest.comparePositionTo(role) <= 0)
      return safeReply(message, 'Bot perlu permission Manage Roles dan role bot harus berada di atas role APPROVE.');
    try {
      await target.roles.add(role, `APPROVE granted by ${message.author.tag}`);
      db.prepare(`INSERT INTO users(discord_user_id,approved_role_granted_at,approved_by) VALUES(?,?,?)
        ON CONFLICT(discord_user_id) DO UPDATE SET approved_role_granted_at=excluded.approved_role_granted_at, approved_by=excluded.approved_by`)
        .run(targetId, new Date().toISOString(), message.author.id);
      audit(message.author.id, 'APPROVE_GRANTED', targetId, { roleId });
      return safeReply(message, `Role APPROVE berhasil diberikan ke <@!${targetId}>.`);
    } catch { return safeReply(message, 'Gagal memberikan role. Periksa hierarchy dan permission bot.'); }
  }

  if (name === 'addrole' || name === 'tbrole') {
    if (!isJuarez(message.member)) return safeReply(message, 'Akses ditolak. Wajib punya role Cartel De Juàrez.');
    const ids = memberIdList(rest);
    const roleIds = roleIdList(rest);
    if (!ids[0] || !roleIds[0]) return safeReply(message, usage(name + ' @anggota @role'));
    const targetId = ids[0], roleId = roleIds[0];
    if (!managedRoleIds().includes(roleId)) return safeReply(message, 'Role itu tidak ada di MANAGED_ROLE_IDS whitelist.');
    const role = await message.guild.roles.fetch(roleId).catch(() => null);
    const target = await message.guild.members.fetch(targetId).catch(() => null);
    const botMember = message.guild.members.me;
    if (!role || !target) return safeReply(message, 'Target member atau role tidak ditemukan.');
    const protectedIds = [
      setting('juarez_role_id', process.env.JUAREZ_ROLE_ID || ''),
      setting('approve_role_id', process.env.APPROVE_ROLE_ID || ''),
      ...String(setting('dev_role_ids', process.env.DEV_ROLE_IDS || '')).split(','),
      ...String(setting('leader_role_ids', process.env.LEADER_ROLE_IDS || '')).split(','),
      ...String(setting('reviewer_role_ids', process.env.REVIEWER_ROLE_IDS || '')).split(','),
      ...String(setting('approver_role_ids', '')).split(',')
    ].filter(Boolean);
    const dangerous = ['Administrator','ManageGuild','ManageRoles','ManageChannels','ManageWebhooks','BanMembers','KickMembers','ManageMessages','MentionEveryone'];
    if (protectedIds.includes(role.id) || role.managed || dangerous.some(permission => role.permissions.has(permission))) {
      return safeReply(message, 'Role terlarang untuk dikelola.');
    }
    if (!botMember.permissions.has('ManageRoles') || botMember.roles.highest.comparePositionTo(role) <= 0)
      return safeReply(message, 'Bot perlu Manage Roles dan hierarchy di atas role target.');
    if (target.id === message.author.id) return safeReply(message, 'Tidak bisa mengubah role diri sendiri.');
    try {
      if (name === 'addrole') await target.roles.add(role);
      else await target.roles.remove(role);
      audit(message.author.id, name.toUpperCase(), targetId, { roleId });
      return safeReply(message, `Role <@&${roleId}> berhasil ${name === 'addrole' ? 'diberikan ke' : 'dicabut dari'} <@!${targetId}>.`);
    } catch { return safeReply(message, 'Aksi gagal. Periksa role hierarchy dan permission.'); }
  }

  if (name === 'config') {
    if (!isDev(message.member)) return safeReply(message, 'Command ini khusus DEV atau owner server.');
    const keys = ['dev_role_ids','reviewer_role_ids','leader_role_ids','approver_role_ids','juarez_role_id','approve_role_id','managed_role_ids','result_channel_id','min_level','name_mode'];
    const lines = keys.map(k => `${k}: ${setting(k, process.env[k.toUpperCase()] || '(not set)')}`);
    return safeReply(message, '```\n' + lines.join('\n') + '\n```');
  }

  const configCommands = {
    setdevrole: ['dev_role_ids','oneRole'], setreviewerrole: ['reviewer_role_ids','oneRole'],
    setleaderrole: ['leader_role_ids','oneRole'], setjuarezrole: ['juarez_role_id','oneRole'],
    setapproverole: ['approve_role_id','oneRole'], setapprovers: ['approver_role_ids','manyRoles'],
    setmanagedroles: ['managed_role_ids','manyRoles'], setresultchannel: ['result_channel_id','channel'],
    setminlevel: ['min_level','number'], setnamemode: ['name_mode','mode']
  };
  if (configCommands[name]) {
    if (!isDev(message.member)) return safeReply(message, 'Hanya DEV atau owner server yang boleh mengubah konfigurasi.');
    const [key, type] = configCommands[name];
    let value = '';
    if (type === 'oneRole') value = roleIdList(rest)[0] || '';
    if (type === 'manyRoles') value = roleIdList(rest).join(',');
    if (type === 'channel') value = rest.match(/<#(\d{15,22})>/)?.[1] || '';
    if (type === 'number') value = /^\d+$/.test(rest) ? rest : '';
    if (type === 'mode') value = ['strict','review'].includes(rest.toLowerCase()) ? rest.toLowerCase() : '';
    if (!value) return safeReply(message, usage(name + (type === 'manyRoles' ? ' @role...' : type === 'number' ? ' angka' : type === 'mode' ? ' strict/review' : type === 'channel' ? ' #channel' : ' @role')));
    if (type === 'manyRoles') {
      const protectedIds = [setting('juarez_role_id', process.env.JUAREZ_ROLE_ID || ''), setting('approve_role_id', process.env.APPROVE_ROLE_ID || '')];
      if (roleIdList(rest).some(id => protectedIds.includes(id))) return safeReply(message, 'Role protected tidak boleh dimasukkan ke daftar ini.');
    }
    if (key === 'min_level' && Number(value) > 10000) return safeReply(message, 'Nilai minimum level tidak valid.');
    saveSetting(key, value);
    audit(message.author.id, 'CONFIG_UPDATED', null, { key, value });
    return safeReply(message, `Konfigurasi ${key} berhasil diperbarui.`);
  }
}
module.exports = { command };
