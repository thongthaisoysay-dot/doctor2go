/**
 * Import function triggers from their respective submodules:
 *
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

const { setGlobalOptions } = require("firebase-functions");
const { onRequest, onCall } = require("firebase-functions/https");
const logger = require("firebase-functions/logger");

const admin = require("firebase-admin");
const { defineSecret } = require("firebase-functions/params");
const lineChannelAccessToken = defineSecret("LINE_CHANNEL_ACCESS_TOKEN");
// ใช้แยกจาก lineChannelAccessToken เพราะฝั่งที่เรียกเข้ามา (ระบบใบรับรองแพทย์) ไม่มี LINE ID token
// ของผู้ใช้ ต่างจากฟังก์ชันอื่นในไฟล์นี้ที่ auth ด้วย LINE token เสมอ
const certSystemApiKey = defineSecret("CERT_SYSTEM_API_KEY");
admin.initializeApp();

const STAFF_LINE_USER_IDS = [
  "Uaeedf1308c5a0fc6d332855290635e27",
  "U200502c455ce0275f77850adf1b5f0c4",
  "Uf9415bb3b7f36cd961c64ec14ce9fb64",
];

function normalizePhone(phoneNumber) {
  return "+66" + phoneNumber.slice(1);
}

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
setGlobalOptions({ maxInstances: 10 });

// Create and deploy your first functions
// https://firebase.google.com/docs/functions/get-started

exports.helloWorld = onRequest((request, response) => {
  logger.info("Hello logs!", { structuredData: true });
  response.send("Hello from Firebase!");
});

exports.completeRegistration = onCall(
  { secrets: [lineChannelAccessToken] },
  async (request) => {
    const lineIdToken = request.data.lineIdToken;
    const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `id_token=${lineIdToken}&client_id=2010746451`,
    });

    const lineData = await lineResponse.json();

    if (!lineResponse.ok) {
      return {
        success: false,
        reason: "invalid_line_token",
        lineData: lineData,
      };
    }

    const lineUserId = lineData.sub;
    const db = admin.firestore();
    const existingQuery = await db
      .collection("members")
      .where("lineUserId", "==", lineUserId)
      .get();

    if (!existingQuery.empty) {
      return { success: false, reason: "duplicate" };
    }

    const memberType = request.data.memberType;

    if (memberType === "corporate") {
      const companyNameInput = (request.data.companyName || "")
        .trim()
        .toLowerCase();
      const companiesSnapshot = await db
        .collection("companies")
        .select("companyName")
        .get();
      const nameAlreadyExists = companiesSnapshot.docs.some(
        (doc) =>
          (doc.data().companyName || "").trim().toLowerCase() ===
          companyNameInput,
      );

      if (nameAlreadyExists) {
        return { success: false, reason: "company_already_exists" };
      }
    }

    const memberCounterRef = db.collection("counters").doc("memberCode");

    const { memberCode } = await db.runTransaction(async (transaction) => {
      const memberCounterDoc = await transaction.get(memberCounterRef);
      const nextMemberNumber =
        (memberCounterDoc.exists ? memberCounterDoc.data().value : 0) + 1;
      const memberCode = `DG-${String(nextMemberNumber).padStart(6, "0")}`;

      let companyId = null;

      if (memberType === "corporate") {
        const newCompanyRef = db.collection("companies").doc();
        companyId = newCompanyRef.id;

        transaction.set(newCompanyRef, {
          companyName: request.data.companyName,
          primaryContactName: request.data.name,
          mobileNumber: request.auth.token.phone_number,
          companyEmail: request.data.email,
          category: request.data.category,
          createdByLineUserId: lineUserId,
          paymentSchedule: "Monthly Settlement",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      transaction.set(memberCounterRef, { value: nextMemberNumber });

      const newMemberRef = db.collection("members").doc();
      transaction.set(newMemberRef, {
        memberCode: memberCode,
        memberType: memberType,
        companyId: companyId,
        role: memberType === "corporate" ? "admin" : null,
        name: request.data.name,
        category: memberType === "individual" ? request.data.category : null,
        email: request.data.email,
        lineUserId: lineUserId,
        phone: request.auth.token.phone_number,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return { memberCode };
    });

    await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${lineChannelAccessToken.value()}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: [
          {
            type: "text",
            text:
              memberType === "corporate"
                ? `Welcome to Doctor2Go Travel Network\nYour company account has been created.\n\nMember Code: ${memberCode}\n\nUse the "Invite a member" button in your profile to add your team - no code needed, just send them the link.\n\nWhen your travelers need a doctor, call us anytime, 24 hours a day.`
                : `Welcome to Doctor2Go Travel Network\nYour registration is complete.\n\nMember Code: ${memberCode}\n\nWhen you need a doctor, call us anytime, 24 hours a day.`,
          },
        ],
      }),
    });
    return { success: true, memberCode: memberCode };
  },
);

exports.getMyProfile = onCall(
  { secrets: [lineChannelAccessToken] },
  async (request) => {
    const lineIdToken = request.data.lineIdToken;

    const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `id_token=${lineIdToken}&client_id=2010746451`,
    });

    const lineData = await lineResponse.json();

    if (!lineResponse.ok)
      return {
        success: false,
        reason: "invalid_line_token",
      };

    const lineUserId = lineData.sub;
    const db = admin.firestore();
    const memberQuery = await db
      .collection("members")
      .where("lineUserId", "==", lineUserId)
      .get();
    if (memberQuery.empty) {
      return {
        success: false,
        reason: "member_not_found",
      };
    }
    const memberDoc = memberQuery.docs[0];
    const memberData = memberDoc.data();

    if (memberData.memberType === "individual") {
      return {
        success: true,
        profile: {
          ...memberData,
          paymentSchedule: "Within 24 Hours",
        },
      };
    }

    const companyDoc = await db
      .collection("companies")
      .doc(memberData.companyId)
      .get();
    const companyData = companyDoc.data();

    return {
      success: true,
      profile: {
        ...memberData,
        companyName: companyData.companyName,
        primaryContactName: companyData.primaryContactName,
        mobileNumber: companyData.mobileNumber,
        companyEmail: companyData.companyEmail,
        category: companyData.category,
        paymentSchedule: companyData.paymentSchedule,
      },
    };
  },
);

exports.createInvite = onCall(async (request) => {
  const lineIdToken = request.data.lineIdToken;
  const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `id_token=${lineIdToken}&client_id=2010746451`,
  });

  const lineData = await lineResponse.json();

  if (!lineResponse.ok) {
    return { success: false, reason: "invalid_line_token" };
  }

  const lineUserId = lineData.sub;
  const db = admin.firestore();
  const memberQuery = await db
    .collection("members")
    .where("lineUserId", "==", lineUserId)
    .get();

  if (memberQuery.empty) {
    return { success: false, reason: "member_not_found" };
  }

  const memberData = memberQuery.docs[0].data();

  if (memberData.role !== "admin") {
    return { success: false, reason: "not_admin" };
  }

  const newInviteRef = db.collection("invites").doc();
  await newInviteRef.set({
    companyId: memberData.companyId,
    createdByLineUserId: lineUserId,
    status: "pending",
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { success: true, inviteToken: newInviteRef.id };
});

exports.searchCompanies = onCall(async (request) => {
  const lineIdToken = request.data.lineIdToken;
  const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `id_token=${lineIdToken}&client_id=2010746451`,
  });

  if (!lineResponse.ok) {
    return { success: false, reason: "invalid_line_token" };
  }

  const searchText = (request.data.query || "").trim().toLowerCase();
  if (searchText.length === 0) {
    return { success: true, companyNames: [] };
  }

  const db = admin.firestore();
  const snapshot = await db.collection("companies").select("companyName").get();

  const matches = snapshot.docs
    .map((doc) => doc.data().companyName)
    .filter((name) => name && name.toLowerCase().includes(searchText));

  matches.sort((a, b) => {
    const aStartsWith = a.toLowerCase().startsWith(searchText);
    const bStartsWith = b.toLowerCase().startsWith(searchText);
    if (aStartsWith && !bStartsWith) return -1;
    if (!aStartsWith && bStartsWith) return 1;
    return a.localeCompare(b);
  });

  return { success: true, companyNames: matches.slice(0, 8) };
});

exports.lookupMember = onCall(async (request) => {
  const lineIdToken = request.data.lineIdToken;
  const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `id_token=${lineIdToken}&client_id=2010746451`,
  });

  if (!lineResponse.ok) {
    return { success: false, reason: "invalid_line_token" };
  }
  const lineData = await lineResponse.json();
  const lineUserId = lineData.sub;

  if (!STAFF_LINE_USER_IDS.includes(lineUserId)) {
    return { success: false, reason: "not_staff" };
  }

  const query = (request.data.query || "").trim();
  if (query.length === 0) {
    return { success: true, members: [] };
  }

  const db = admin.firestore();
  const isPhoneSearch = /^\d+$/.test(query);

  let matchedMemberDocs;

  if (isPhoneSearch) {
    const normalizedPhone = normalizePhone(query);
    const memberQuery = await db
      .collection("members")
      .where("phone", "==", normalizedPhone)
      .get();
    matchedMemberDocs = memberQuery.docs;
  } else {
    const allMembersSnapshot = await db.collection("members").get();
    matchedMemberDocs = allMembersSnapshot.docs.filter((doc) =>
      doc.data().name.toLowerCase().includes(query.toLowerCase()),
    );
  }

  // ส่วนนี้เตรียมไว้ให้ - ดึงข้อมูลบริษัททั้งหมดมาเก็บไว้ล่วงหน้า
  // (แทนที่จะ query บริษัททีละคนทีละคน ซึ่งช้าและ query ซ้ำซ้อนถ้าเจอหลายคนบริษัทเดียวกัน)
  const companiesSnapshot = await db.collection("companies").get();
  const companiesById = {};
  companiesSnapshot.docs.forEach((doc) => {
    companiesById[doc.id] = doc.data();
  });

  const members = matchedMemberDocs.map((doc) => {
    const memberData = doc.data();
    if (memberData.memberType !== "corporate") {
      return {
        name: memberData.name,
        phone: memberData.phone,
        memberType: memberData.memberType,
        memberCode: memberData.memberCode,
        lineUserId: memberData.lineUserId,
      };
    }
    const companyData = companiesById[memberData.companyId];
    return {
      name: memberData.name,
      phone: memberData.phone,
      memberCode: memberData.memberCode,
      memberType: memberData.memberType,
      companyName: companyData.companyName,
      role: memberData.role,
      lineUserId: memberData.lineUserId,
    };
  });

  return { success: true, members: members };
});

exports.claimInvite = onCall(
  { secrets: [lineChannelAccessToken] },
  async (request) => {
    const lineIdToken = request.data.lineIdToken;
    const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `id_token=${lineIdToken}&client_id=2010746451`,
    });

    const lineData = await lineResponse.json();

    if (!lineResponse.ok) {
      return { success: false, reason: "invalid_line_token" };
    }

    const lineUserId = lineData.sub;
    const db = admin.firestore();
    const existingQuery = await db
      .collection("members")
      .where("lineUserId", "==", lineUserId)
      .get();

    if (!existingQuery.empty) {
      return { success: false, reason: "duplicate" };
    }

    const inviteToken = request.data.inviteToken;
    const inviteRef = db.collection("invites").doc(inviteToken);
    const memberCounterRef = db.collection("counters").doc("memberCode");

    let memberCode;
    try {
      ({ memberCode } = await db.runTransaction(async (transaction) => {
        const inviteDoc = await transaction.get(inviteRef);
        if (!inviteDoc.exists || inviteDoc.data().status !== "pending") {
          throw new Error("invalid_invite");
        }
        const companyId = inviteDoc.data().companyId;

        const memberCounterDoc = await transaction.get(memberCounterRef);
        const nextMemberNumber =
          (memberCounterDoc.exists ? memberCounterDoc.data().value : 0) + 1;
        const memberCode = `DG-${String(nextMemberNumber).padStart(6, "0")}`;

        transaction.set(memberCounterRef, { value: nextMemberNumber });

        const newMemberRef = db.collection("members").doc();
        transaction.set(newMemberRef, {
          memberCode: memberCode,
          memberType: "corporate",
          companyId: companyId,
          role: "member",
          name: request.data.name,
          category: null,
          email: null,
          lineUserId: lineUserId,
          phone: request.auth.token.phone_number,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        transaction.update(inviteRef, {
          status: "used",
          usedByLineUserId: lineUserId,
          usedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { memberCode };
      }));
    } catch (error) {
      if (error.message === "invalid_invite") {
        return { success: false, reason: "invalid_invite" };
      }
      throw error;
    }

    await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${lineChannelAccessToken.value()}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: [
          {
            type: "text",
            text: `Welcome to Doctor2Go Travel Network\nYou've joined your company's account.\n\nMember Code: ${memberCode}\n\nWhen you need a doctor, call us anytime, 24 hours a day.`,
          },
        ],
      }),
    });

    return { success: true, memberCode: memberCode };
  },
);

exports.notifyDispatch = onCall(
  { secrets: [lineChannelAccessToken] },
  async (request) => {
    const lineIdToken = request.data.lineIdToken;
    const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `id_token=${lineIdToken}&client_id=2010746451`,
    });
    if (!lineResponse.ok) {
      return { success: false, reason: "invalid_line_token" };
    }
    const lineData = await lineResponse.json();
    const lineUserId = lineData.sub;
    if (!STAFF_LINE_USER_IDS.includes(lineUserId)) {
      return { success: false, reason: "not_staff" };
    }

    const targetLineUserId = request.data.targetLineUserId;
    const location = (request.data.location || "").trim();
    const destinationText = location || "your location";

    const pushResponse = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${lineChannelAccessToken.value()}`,
      },
      body: JSON.stringify({
        to: targetLineUserId,
        messages: [
          {
            type: "text",
            text: `Thank you for using Doctor2Go. We are sending a doctor to ${destinationText}, arriving within 40 minutes. 🚑`,
          },
        ],
      }),
    });

    if (!pushResponse.ok) {
      const pushError = await pushResponse.text();
      logger.error("notifyDispatch push failed", pushError);
      return { success: false, reason: "push_failed", pushError: pushError };
    }

    return { success: true };
  },
);

// เรียกจากระบบใบรับรองแพทย์ (server-to-server) หลังหมอกดออกใบเสร็จ
// auth ด้วย x-api-key แทน LINE ID token เพราะฝั่งที่เรียกไม่มี LINE session ของผู้ใช้
exports.notifyCertificateContact = onRequest(
  { secrets: [lineChannelAccessToken, certSystemApiKey] },
  async (request, response) => {
    if (request.method !== "POST") {
      return response.status(405).json({ success: false, reason: "method_not_allowed" });
    }

    if (request.get("x-api-key") !== certSystemApiKey.value()) {
      return response.status(401).json({ success: false, reason: "invalid_api_key" });
    }

    const contactName = (request.body.contactName || "").trim();
    const contactPhone = (request.body.contactPhone || "").trim();
    const pdfBase64 = request.body.pdfBase64;

    if (!contactPhone || !pdfBase64) {
      return response.status(400).json({ success: false, reason: "missing_fields" });
    }

    // contactPhone มาจาก searchMemberForCertificate เสมอ (หน้า certificate-print.js บังคับให้ค้นหา/เลือกก่อน)
    // ซึ่งคืนค่า phone ตามที่เก็บใน Firestore (+66...) มาแล้ว จึงไม่ต้อง normalizePhone() ซ้ำ
    // (ถ้า normalize ซ้ำ เลข +66 เดิมจะโดนตัด "+" ออกแล้วเติม "+66" ซ้อนกลายเป็นเบอร์ผิด)
    const db = admin.firestore();
    const memberQuery = await db
      .collection("members")
      .where("phone", "==", contactPhone)
      .get();

    if (memberQuery.empty) {
      return response.status(404).json({ success: false, reason: "member_not_found" });
    }

    const lineUserId = memberQuery.docs[0].data().lineUserId;

    // LINE Messaging API ไม่มี message type สำหรับแนบไฟล์ PDF ตรงๆ
    // เลยต้องฝากไฟล์ไว้ที่ Storage ก่อน แล้วส่งเป็นลิงก์แทน
    const bucket = admin.storage().bucket();
    const filePath = `receipts/${Date.now()}-${contactPhone}.pdf`;
    const file = bucket.file(filePath);

    await file.save(Buffer.from(pdfBase64, "base64"), {
      contentType: "application/pdf",
    });

    const [downloadUrl] = await file.getSignedUrl({
      action: "read",
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    const greetingName = contactName ? `คุณ${contactName} ` : "";

    const pushResponse = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${lineChannelAccessToken.value()}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: [
          {
            type: "text",
            text: `เรียน ${greetingName}ตรวจคนไข้สำเร็จแล้ว กรุณารอรับ Reward\n\nใบเสร็จของคุณ:\n${downloadUrl}`,
          },
        ],
      }),
    });

    if (!pushResponse.ok) {
      const pushError = await pushResponse.text();
      logger.error("notifyCertificateContact push failed", pushError);
      return response.status(502).json({ success: false, reason: "push_failed" });
    }

    return response.status(200).json({ success: true });
  },
);

// เรียกจากระบบใบรับรองแพทย์ตอนพิมพ์หาผู้ติดต่อ (autocomplete) ก่อนกด Notify LINE
// ใช้ตรรกะค้นหาเดียวกับ lookupMember แต่ auth ด้วย x-api-key แทน staff LINE token
// และไม่ส่ง lineUserId กลับไปฝั่ง browser เก็บไว้ resolve อีกทีตอน push จริงใน notifyCertificateContact เท่านั้น
exports.searchMemberForCertificate = onRequest(
  { secrets: [certSystemApiKey] },
  async (request, response) => {
    if (request.get("x-api-key") !== certSystemApiKey.value()) {
      return response.status(401).json({ success: false, reason: "invalid_api_key" });
    }

    const query = (request.query.query || "").trim();

    if (query.length === 0) {
      return response.status(200).json({ success: true, members: [] });
    }

    const db = admin.firestore();
    const isPhoneSearch = /^\d+$/.test(query);

    let matchedMemberDocs;

    if (isPhoneSearch) {
      const normalizedPhone = normalizePhone(query);
      const memberQuery = await db
        .collection("members")
        .where("phone", "==", normalizedPhone)
        .get();
      matchedMemberDocs = memberQuery.docs;
    } else {
      const allMembersSnapshot = await db.collection("members").get();
      matchedMemberDocs = allMembersSnapshot.docs.filter((doc) =>
        (doc.data().name || "").toLowerCase().includes(query.toLowerCase()),
      );
    }

    const members = matchedMemberDocs.slice(0, 8).map((doc) => {
      const memberData = doc.data();
      return {
        name: memberData.name,
        phone: memberData.phone,
        memberCode: memberData.memberCode,
        memberType: memberData.memberType,
      };
    });

    return response.status(200).json({ success: true, members: members });
  },
);

// ดึงรายชื่อสมาชิกทั้งหมด สำหรับหน้า "All Members" ฝั่ง staff เท่านั้น
// ใช้ตรรกะ auth เดียวกับ lookupMember และตรรกะรวมข้อมูลบริษัทแบบเดียวกับ getMyProfile
exports.listAllMembers = onCall(async (request) => {
  const lineIdToken = request.data.lineIdToken;
  const lineResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `id_token=${lineIdToken}&client_id=2010746451`,
  });

  if (!lineResponse.ok) {
    return { success: false, reason: "invalid_line_token" };
  }
  const lineData = await lineResponse.json();
  const lineUserId = lineData.sub;

  if (!STAFF_LINE_USER_IDS.includes(lineUserId)) {
    return { success: false, reason: "not_staff" };
  }

  const db = admin.firestore();

  const [membersSnapshot, companiesSnapshot] = await Promise.all([
    db.collection("members").get(),
    db.collection("companies").get(),
  ]);

  const companiesById = {};
  companiesSnapshot.docs.forEach((doc) => {
    companiesById[doc.id] = doc.data();
  });

  const members = membersSnapshot.docs.map((doc) => {
    const memberData = doc.data();

    if (memberData.memberType !== "corporate") {
      return {
        name: memberData.name,
        phone: memberData.phone,
        email: memberData.email,
        memberType: memberData.memberType,
        memberCode: memberData.memberCode,
        category: memberData.category,
        paymentSchedule: "Within 24 Hours",
        createdAt: memberData.createdAt,
        lineUserId: memberData.lineUserId,
      };
    }

    const companyData = companiesById[memberData.companyId] || {};
    return {
      name: memberData.name,
      phone: memberData.phone,
      email: memberData.email,
      memberType: memberData.memberType,
      memberCode: memberData.memberCode,
      role: memberData.role,
      companyName: companyData.companyName,
      category: companyData.category,
      paymentSchedule: companyData.paymentSchedule,
      createdAt: memberData.createdAt,
      lineUserId: memberData.lineUserId,
    };
  });

  return { success: true, members: members };
});
