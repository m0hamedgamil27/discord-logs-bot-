// discordbot.js (Big Brother Edition - Total Surveillance)
import { Client, GatewayIntentBits, Partials, AuditLogEvent } from "discord.js";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import dotenv from "dotenv";
import { exec } from "child_process";

dotenv.config();

// ====================== 1. CONFIG & SETUP ======================
if (!process.env.BOT_TOKEN) {
  console.error("❌ مصيبة: مفيش BOT_TOKEN في ملف .env");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // ضروري جداً لقراءة الشات
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildEmojisAndStickers,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildBans
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User, Partials.GuildMember]
});

// قراءة ملف الكونفج
const getConfig = () => {
  const path = join(process.cwd(), "config.json");
  if (!existsSync(path)) return null;
  try {
    const data = readFileSync(path, "utf8").replace(/,(\s*})/g, '$1');
    return JSON.parse(data);
  } catch (e) { return null; }
};

// دالة تجيب روم اللوجات
const getLogChannel = async (guild) => {
  const config = getConfig();
  if (!config || !config[guild.id]) return null;
  const channelId = config[guild.id];
  try {
    let ch = guild.channels.cache.get(channelId);
    if (!ch) ch = await guild.channels.fetch(channelId).catch(() => null);
    return ch;
  } catch (e) { return null; }
};

// دالة معرفة الفاعل
const getExecutor = async (guild, type, targetId = null) => {
  try {
    await new Promise(r => setTimeout(r, 1500)); 
    const logs = await guild.fetchAuditLogs({ limit: 1, type });
    const entry = logs.entries.first();
    if (entry && (Date.now() - entry.createdTimestamp < 10000)) {
       if (targetId && entry.target?.id !== targetId) return null;
       return entry.executor; 
    }
    return null;
  } catch { return null; }
};

const time = () => `<t:${Math.floor(Date.now() / 1000)}:R>`; // التوقيت النسبي

// ====================== 2. STARTUP & AUTO-NOTIFY ======================
client.once("clientReady", async () => {
  console.log(`✅ System Online: ${client.user.tag}`);
  
  // لفة على كل السيرفرات المتسجلة عشان يبلغهم إنه اشتغل
  const config = getConfig();
  if (config) {
    for (const [guildId, channelId] of Object.entries(config)) {
        try {
            const guild = await client.guilds.fetch(guildId);
            const ch = await guild.channels.fetch(channelId);
            if (ch) {
                await ch.send("صبح صباح صبح بشريه واسكندريه غرقانه مايه " + time());
            }
        } catch (e) {
            console.log(`⚠️ فشل إرسال رسالة البدء لسيرفر ${guildId}: ${e.message}`);
        }
    }
  }
});

// ====================== 3. TOTAL CHAT LOGGING (طلبك) ======================
// Spam detection
const messageTracker = new Map(); // userId -> { count, firstMessageTime }
const SPAM_THRESHOLD = 5; // messages
const SPAM_WINDOW = 3000; // 3 seconds

client.on("messageCreate", async (msg) => {
  if (msg.author.bot || !msg.guild) return;
  const logCh = await getLogChannel(msg.guild);
  if (!logCh) return;
  
  // ⛔ منع اللوج اللانهائي (لو الرسالة جوه روم اللوجات نفسها منسجلهاش)
  if (msg.channel.id === logCh.id) return;

  // 🚨 Spam Detection
  const odId = msg.author.id;
  const now = Date.now();
  const tracker = messageTracker.get(odId);
  
  if (tracker && (now - tracker.firstMessageTime) < SPAM_WINDOW) {
    tracker.count++;
    if (tracker.count === SPAM_THRESHOLD) {
      logCh.send(`🚨 **SPAM DETECTED!** العضو ${msg.author.tag} بيعمل سبام في <#${msg.channel.id}> (${SPAM_THRESHOLD} رسايل في ${SPAM_WINDOW/1000} ثواني)`);
    }
  } else {
    messageTracker.set(odId, { count: 1, firstMessageTime: now });
  }
  // Clean up old entries
  setTimeout(() => messageTracker.delete(odId), SPAM_WINDOW);

  // 1. كشف لينكات الدعوة (Invite Links) - مفاجأة 1
  if (msg.content.includes("discord.gg/") || msg.content.includes("discord.com/invite/")) {
     logCh.send(`🚨 **INVITE DETECTED:** العضو ${msg.author} نشر لينك سيرفر في <#${msg.channel.id}>!`);
  }

  // 2. تسجيل الرسالة العادية (Total Surveillance)
  const content = msg.content || "(ملف/صورة)";
  const attachments = msg.attachments.size > 0 ? `\n📎 **ملفات:** ${msg.attachments.map(a => a.url).join("\n")}` : "";
  
  // بنستخدم Embed صغير أو رسالة نصية واضحة
  // اخترنا رسالة نصية عشان تكون خفيفة وسريعة
  logCh.send(`💬 **[${msg.channel.name}]** ${msg.author.tag}: ${content}${attachments}`);
});

// ====================== 4. MESSAGE DELETE & EDIT (Ghost Ping) ======================
client.on("messageDelete", async (msg) => {
  if (!msg.guild || msg.author?.bot) return;
  const logCh = await getLogChannel(msg.guild);
  if (!logCh) return;

  const content = msg.content ? msg.content : "*(محتوى غير نصي)*";
  const executor = await getExecutor(msg.guild, AuditLogEvent.MessageDelete, msg.author?.id);

  // مفاجأة 2: Ghost Ping Detector (لو الرسالة كان فيها منشن)
  if (msg.mentions.users.size > 0) {
      logCh.send(`👻 **GHOST PING DETECTED!**\n👤 **الفاعل:** ${msg.author.tag}\n📍 **الروم:** <#${msg.channel.id}>\n👥 **منشن لـ:** ${msg.mentions.users.map(u => u.tag).join(", ")}`);
  }

  logCh.send(`🗑️ **رسالة اتحذفت** في <#${msg.channel.id}>\n👤 **الكاتب:** ${msg.author.tag}\n🧹 **بواسطة:** ${executor ? `**${executor.tag}**` : "نفسه/مجهول"}\n📝 **المحتوى:** \`\`\`${content}\`\`\``);
});

client.on("messageUpdate", async (oldMsg, newMsg) => {
  if (!newMsg.guild || newMsg.author?.bot) return;
  if (oldMsg.content === newMsg.content) return; 

  const logCh = await getLogChannel(newMsg.guild);
  if (!logCh) return;

  logCh.send(`✏️ **رسالة تعدلت** في <#${newMsg.channel.id}> | **${newMsg.author.tag}**:\n🔴 **قبل:** ${oldMsg.content}\n🟢 **بعد:** ${newMsg.content}`);
});

// Bulk Message Delete
client.on("messageDeleteBulk", async (messages) => {
  const first = messages.first();
  if (!first?.guild) return;
  const logCh = await getLogChannel(first.guild);
  if (!logCh) return;
  
  const executor = await getExecutor(first.guild, AuditLogEvent.MessageBulkDelete);
  logCh.send(`🗑️ **BULK DELETE:** ${messages.size} رسالة اتحذفوا من <#${first.channel.id}> (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

// ====================== 5. VOICE & CAMERA (دبة النملة) ======================
// Track recent disconnections for reconnect detection
const recentDisconnects = new Map(); // userId -> { channelId, channelName, timestamp }

// Voice time tracking
const voiceJoinTimes = new Map(); // userId -> { channelId, channelName, joinTime }

client.on("voiceStateUpdate", async (oldState, newState) => {
  const guild = newState.guild;
  const logCh = await getLogChannel(guild);
  if (!logCh) return;

  const userTag = `**${newState.member.user.tag}**`;
  const userId = newState.member.id;

  // حركة (دخول/خروج/نقل)
  if (!oldState.channelId && newState.channelId) {
    // Check if this is a reconnect (user was recently disconnected)
    const lastDisconnect = recentDisconnects.get(userId);
    if (lastDisconnect && (Date.now() - lastDisconnect.timestamp < 30000)) { // 30 seconds window
      const executor = await getExecutor(guild, AuditLogEvent.MemberDisconnect, userId);
      if (executor) {
        logCh.send(`🔄 ${userTag} رجع تاني بعد ما ${executor.tag} طرده من **${lastDisconnect.channelName}** ودخل **${newState.channel.name}**`);
      } else {
        logCh.send(`🔄 ${userTag} عمل reconnect ودخل **${newState.channel.name}** (كان في **${lastDisconnect.channelName}**)`);
      }
      recentDisconnects.delete(userId);
    } else {
      logCh.send(`🔊 ${userTag} حبيب قلبي اخبارك عامل اي **${newState.channel.name}**`);
    }
  }
  
  if (oldState.channelId && !newState.channelId) {
    // Store the disconnect info (don't log yet, wait to see if they reconnect)
    recentDisconnects.set(userId, {
      channelId: oldState.channelId,
      channelName: oldState.channel.name,
      timestamp: Date.now()
    });
    // Log disconnect after 30 seconds if they didn't reconnect
    setTimeout(() => {
      if (recentDisconnects.has(userId) && recentDisconnects.get(userId).channelId === oldState.channelId) {
        logCh.send(`🔇 ${userTag} غار في ستين داهيه**${oldState.channel.name}**`);
        recentDisconnects.delete(userId);
      }
    }, 5000); // Wait 5 seconds before logging disconnect
  }
  
  if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) {
      const executor = await getExecutor(guild, AuditLogEvent.MemberMove, newState.member.id);
      logCh.send(`➡️ ${userTag} اتخطف من **${oldState.channel.name}** لـ **${newState.channel.name}** ${executor ? `بواسطة **${executor.tag}**` : ""}`);
  }
  


  // Voice Time Tracking
  if (!oldState.channelId && newState.channelId) {
    voiceJoinTimes.set(userId, { odId: newState.channelId, channelName: newState.channel.name, joinTime: Date.now() });
  }
  if (oldState.channelId && !newState.channelId) {
    const joinData = voiceJoinTimes.get(userId);
    if (joinData) {
      const duration = Math.floor((Date.now() - joinData.joinTime) / 1000);
      const hours = Math.floor(duration / 3600);
      const minutes = Math.floor((duration % 3600) / 60);
      const seconds = duration % 60;
      const timeStr = hours > 0 ? `${hours}h ${minutes}m ${seconds}s` : minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
      logCh.send(`⏱️ ${userTag} قعد في الفويس **${timeStr}**`);
      voiceJoinTimes.delete(userId);
    }
  }

  // كاميرا & ستريم
  if (!oldState.selfVideo && newState.selfVideo) logCh.send(`📹 ${userTag} فتح **كاميرا** في ${newState.channel.name}`);
  if (oldState.selfVideo && !newState.selfVideo && newState.channelId) logCh.send(`📹 ${userTag} قفل **الكاميرا** في ${newState.channel.name}`);
  if (!oldState.streaming && newState.streaming) logCh.send(`📺 ${userTag} بيعمل **Share Screen** في ${newState.channel.name}`);
  if (oldState.streaming && !newState.streaming && newState.channelId) logCh.send(`📺 ${userTag} وقف **Share Screen** في ${newState.channel.name}`);

  // Self Mute/Deafen
  if (!oldState.selfMute && newState.selfMute && newState.channelId) logCh.send(`🔇 ${userTag} عمل **Self Mute** في ${newState.channel.name}`);
  if (oldState.selfMute && !newState.selfMute && newState.channelId) logCh.send(`🔊 ${userTag} فك **Self Mute** في ${newState.channel.name}`);
  if (!oldState.selfDeaf && newState.selfDeaf && newState.channelId) logCh.send(`🔇 ${userTag} عمل **Self Deafen** في ${newState.channel.name}`);
  if (oldState.selfDeaf && !newState.selfDeaf && newState.channelId) logCh.send(`🔊 ${userTag} فك **Self Deafen** في ${newState.channel.name}`);

  // Server Mute/Deafen (Admin Action)
  if (!oldState.serverMute && newState.serverMute) {
    const executor = await getExecutor(guild, AuditLogEvent.MemberUpdate, newState.member.id);
    logCh.send(`🔇 ${userTag} اتخرص (Server Mute) من ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }
  if (oldState.serverMute && !newState.serverMute) {
    const executor = await getExecutor(guild, AuditLogEvent.MemberUpdate, newState.member.id);
    logCh.send(`🔊 ${userTag} اتفك عنه الخرس (Server Unmute) من ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }

  // Server Deafen/Undeafen (Admin Action)
  if (!oldState.serverDeaf && newState.serverDeaf) {
    const executor = await getExecutor(guild, AuditLogEvent.MemberUpdate, newState.member.id);
    logCh.send(`🔇 ${userTag} اتصم (Server Deafen) من ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }
  if (oldState.serverDeaf && !newState.serverDeaf) {
    const executor = await getExecutor(guild, AuditLogEvent.MemberUpdate, newState.member.id);
    logCh.send(`🔊 ${userTag} اتفك عنه الصمم (Server Undeafen) من ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }

  // Stage channel suppress check
  if (oldState.suppress !== newState.suppress && newState.channel) {
    const executor = await getExecutor(guild, AuditLogEvent.MemberUpdate, newState.member.id);
    logCh.send(`🔈 ${userTag} تم ${newState.suppress ? "كتمه" : "إلغاء كتمه"} في **${newState.channel.name}** من ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }
});
  


// ====================== 6. TIMEOUT & MEMBER UPDATES (مفاجأة 3) ======================
client.on("guildMemberUpdate", async (oldM, newM) => {
  const logCh = await getLogChannel(newM.guild);
  if (!logCh) return;

  // Timeout Check (Communication Disabled)
  if (!oldM.isCommunicationDisabled() && newM.isCommunicationDisabled()) {
      const executor = await getExecutor(newM.guild, AuditLogEvent.MemberUpdate, newM.id);
      const until = newM.communicationDisabledUntil;
      logCh.send(`🤐 **في الانفرادي:** العضو ${newM.user.tag} خد تيم أوت لحد <t:${Math.floor(until / 1000)}:f>\n⚖️ **بواسطة:** ${executor ? `**${executor.tag}**` : "مجهول"}`);
  }
  
  // Timeout Removed
  if (oldM.isCommunicationDisabled() && !newM.isCommunicationDisabled()) {
      const executor = await getExecutor(newM.guild, AuditLogEvent.MemberUpdate, newM.id);
      logCh.send(`🗣️ **TIMEOUT REMOVED:** العضو ${newM.user.tag} اتفك عنه التيم أوت. (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }

  // Nickname Change
  if (oldM.nickname !== newM.nickname) {
    logCh.send(`🏷️ **تغيير اسم:** ${newM.user.tag} غير اسمه: \`${oldM.nickname || oldM.user.username}\` ➔ \`${newM.nickname || newM.user.username}\``);
  }

  // Role Changes
  const oldRoles = oldM.roles.cache;
  const newRoles = newM.roles.cache;
  
  // Roles Added
  const addedRoles = newRoles.filter(role => !oldRoles.has(role.id));
  if (addedRoles.size > 0) {
    const executor = await getExecutor(newM.guild, AuditLogEvent.MemberRoleUpdate, newM.id);
    const roleNames = addedRoles.map(r => `\`${r.name}\``).join(", ");
    logCh.send(`🎭 **اترقي ** ${newM.user.tag} اخد رول ${roleNames} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
  
  // Roles Removed
  const removedRoles = oldRoles.filter(role => !newRoles.has(role.id));
  if (removedRoles.size > 0) {
    const executor = await getExecutor(newM.guild, AuditLogEvent.MemberRoleUpdate, newM.id);
    const roleNames = removedRoles.map(r => `\`${r.name}\``).join(", ");
    logCh.send(`🎭 **اتشال منو الترقيه ** ${newM.user.tag} اتشال منه رول ${roleNames} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

// ====================== 7. BAN & ROLES ======================
client.on("guildBanAdd", async (ban) => {
  const logCh = await getLogChannel(ban.guild);
  if(logCh) {
      const executor = await getExecutor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
      logCh.send(`🔨 **BAN:** ${ban.user.tag} اتبند. (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

client.on("guildMemberAdd", async (m) => {
  const logCh = await getLogChannel(m.guild);
  if (!logCh) return;
  
  logCh.send(`🟢 **Join:** ${m.user.tag} وصل الحجز.`);
  
  // Account Age Warning (Alt Detection)
  const accountAge = Date.now() - m.user.createdTimestamp;
  const daysOld = Math.floor(accountAge / (1000 * 60 * 60 * 24));
  
  if (daysOld < 7) {
    logCh.send(`⚠️ **NEW ACCOUNT WARNING!** ${m.user.tag} أكاونت جديد (${daysOld} يوم) - ممكن يكون Alt!`);
  } else if (daysOld < 30) {
    logCh.send(`📅 **Account Info:** ${m.user.tag} أكاونت عمره ${daysOld} يوم`);
  }
});

client.on("guildMemberRemove", async (m) => {
  const logCh = await getLogChannel(m.guild);
  if (logCh) logCh.send(`🔴 **Leave:** ${m.user.tag} مشي من الحجز.`);
});

// Unban Logging
client.on("guildBanRemove", async (ban) => {
  const logCh = await getLogChannel(ban.guild);
  if (logCh) {
    const executor = await getExecutor(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);
    logCh.send(`🔓 **UNBAN:** ${ban.user.tag} اتفك بانه. (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

// ====================== 8. CHANNEL EVENTS ======================
client.on("channelCreate", async (channel) => {
  if (!channel.guild) return;
  const logCh = await getLogChannel(channel.guild);
  if (!logCh) return;
  const executor = await getExecutor(channel.guild, AuditLogEvent.ChannelCreate, channel.id);
  logCh.send(`📢 **Channel Created:** #${channel.name} (${channel.type === 2 ? "Voice" : "Text"}) (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("channelDelete", async (channel) => {
  if (!channel.guild) return;
  const logCh = await getLogChannel(channel.guild);
  if (!logCh) return;
  const executor = await getExecutor(channel.guild, AuditLogEvent.ChannelDelete, channel.id);
  logCh.send(`❌ **Channel Deleted:** #${channel.name} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("channelUpdate", async (oldChannel, newChannel) => {
  if (!newChannel.guild) return;
  const logCh = await getLogChannel(newChannel.guild);
  if (!logCh) return;
  
  const changes = [];
  if (oldChannel.name !== newChannel.name) changes.push(`الاسم: \`${oldChannel.name}\` ➔ \`${newChannel.name}\``);
  if (oldChannel.topic !== newChannel.topic) changes.push(`الوصف اتغير`);
  if (oldChannel.nsfw !== newChannel.nsfw) changes.push(`NSFW: ${newChannel.nsfw ? "ON" : "OFF"}`);
  
  if (changes.length > 0) {
    const executor = await getExecutor(newChannel.guild, AuditLogEvent.ChannelUpdate, newChannel.id);
    logCh.send(`🔧 **Channel Updated:** #${newChannel.name}\n${changes.join("\n")} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

// ====================== 9. ROLE EVENTS ======================
client.on("roleCreate", async (role) => {
  const logCh = await getLogChannel(role.guild);
  if (!logCh) return;
  const executor = await getExecutor(role.guild, AuditLogEvent.RoleCreate, role.id);
  logCh.send(`🎨 **Role Created:** \`${role.name}\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("roleDelete", async (role) => {
  const logCh = await getLogChannel(role.guild);
  if (!logCh) return;
  const executor = await getExecutor(role.guild, AuditLogEvent.RoleDelete, role.id);
  logCh.send(`🗑️ **Role Deleted:** \`${role.name}\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("roleUpdate", async (oldRole, newRole) => {
  const logCh = await getLogChannel(newRole.guild);
  if (!logCh) return;
  
  const changes = [];
  if (oldRole.name !== newRole.name) changes.push(`الاسم: \`${oldRole.name}\` ➔ \`${newRole.name}\``);
  if (oldRole.color !== newRole.color) changes.push(`اللون اتغير`);
  if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) changes.push(`الصلاحيات اتغيرت`);
  
  if (changes.length > 0) {
    const executor = await getExecutor(newRole.guild, AuditLogEvent.RoleUpdate, newRole.id);
    logCh.send(`🔧 **Role Updated:** \`${newRole.name}\`\n${changes.join("\n")} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

// ====================== 10. WEBHOOK EVENTS ======================
client.on("webhookUpdate", async (channel) => {
  const logCh = await getLogChannel(channel.guild);
  if (!logCh) return;
  
  try {
    const executor = await getExecutor(channel.guild, AuditLogEvent.WebhookCreate) || 
                     await getExecutor(channel.guild, AuditLogEvent.WebhookDelete) ||
                     await getExecutor(channel.guild, AuditLogEvent.WebhookUpdate);
    logCh.send(`🔗 **Webhook Changed:** في #${channel.name} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  } catch (e) {
    logCh.send(`🔗 **Webhook Changed:** في #${channel.name}`);
  }
});

// ====================== 11. EMOJI & STICKER EVENTS ======================
client.on("emojiCreate", async (emoji) => {
  const logCh = await getLogChannel(emoji.guild);
  if (!logCh) return;
  const executor = await getExecutor(emoji.guild, AuditLogEvent.EmojiCreate, emoji.id);
  logCh.send(`😀 **Emoji Added:** ${emoji} \`:${emoji.name}:\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("emojiDelete", async (emoji) => {
  const logCh = await getLogChannel(emoji.guild);
  if (!logCh) return;
  const executor = await getExecutor(emoji.guild, AuditLogEvent.EmojiDelete, emoji.id);
  logCh.send(`😢 **Emoji Removed:** \`:${emoji.name}:\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("stickerCreate", async (sticker) => {
  const logCh = await getLogChannel(sticker.guild);
  if (!logCh) return;
  const executor = await getExecutor(sticker.guild, AuditLogEvent.StickerCreate, sticker.id);
  logCh.send(`🏷️ **Sticker Added:** \`${sticker.name}\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

client.on("stickerDelete", async (sticker) => {
  const logCh = await getLogChannel(sticker.guild);
  if (!logCh) return;
  const executor = await getExecutor(sticker.guild, AuditLogEvent.StickerDelete, sticker.id);
  logCh.send(`🏷️ **Sticker Removed:** \`${sticker.name}\` (بواسطة: ${executor ? executor.tag : "مجهول"})`);
});

// ====================== 12. SERVER SETTINGS ======================
client.on("guildUpdate", async (oldGuild, newGuild) => {
  const logCh = await getLogChannel(newGuild);
  if (!logCh) return;
  
  const changes = [];
  if (oldGuild.name !== newGuild.name) changes.push(`اسم السيرفر: \`${oldGuild.name}\` ➔ \`${newGuild.name}\``);
  if (oldGuild.icon !== newGuild.icon) changes.push(`الأيقونة اتغيرت`);
  if (oldGuild.banner !== newGuild.banner) changes.push(`البانر اتغير`);
  if (oldGuild.description !== newGuild.description) changes.push(`الوصف اتغير`);
  if (oldGuild.vanityURLCode !== newGuild.vanityURLCode) changes.push(`Vanity URL: \`${oldGuild.vanityURLCode}\` ➔ \`${newGuild.vanityURLCode}\``);
  
  if (changes.length > 0) {
    const executor = await getExecutor(newGuild, AuditLogEvent.GuildUpdate);
    logCh.send(`⚙️ **Server Updated:**\n${changes.join("\n")} (بواسطة: ${executor ? executor.tag : "مجهول"})`);
  }
});

client.login(process.env.BOT_TOKEN);