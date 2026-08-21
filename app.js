import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-functions.js";

//เปรียบเหมือนบัตรประชาชนของ App
const firebaseConfig = {
  apiKey: "AIzaSyCxgm57abKPktxBObHit1CUH80gjNtDY4s",
  authDomain: "doctor2go-725a4.firebaseapp.com",
  projectId: "doctor2go-725a4",
  storageBucket: "doctor2go-725a4.firebasestorage.app",
  messagingSenderId: "1066125809000",
  appId: "1:1066125809000:web:88c609ac2e1f5e9094b2dd",
};

//เปิดใช้ Firebase โดยใช้ firebaseConfig  พอได้เก็บไว้ใน ----> firebaseApp
const firebaseApp = initializeApp(firebaseConfig);
//ขอระบบ Login ของ firebaseAppนี้ พอได้เอามาเก็บไว้ที่ตัวแปร ----> auth
const auth = getAuth(firebaseApp);
//แปลว่า ขอ Database ของ firebaseApp นี้ ค่าที่ได้เก็บไว้ใน ----> db
const db = getFirestore(firebaseApp);

const functions = getFunctions(firebaseApp);

const completeRegistration = httpsCallable(functions, "completeRegistration");

//เอาไว้เก็บรหัสประจำตัวของ Liff App
const LIFF_ID = "2010746451-zVL3e0wH";
const ADMIN_LINE_USER_TDS = [
  "Uaeedf1308c5a0fc6d332855290635e27",
  "U200502c455ce0275f77850adf1b5f0c4",
  "Uf9415bb3b7f36cd961c64ec14ce9fb64",
];

const DOCTOR2GO_PHONE = "0856630663";

const getMyProfile = httpsCallable(functions, "getMyProfile");
const createInvite = httpsCallable(functions, "createInvite");
const claimInvite = httpsCallable(functions, "claimInvite");
const searchCompanies = httpsCallable(functions, "searchCompanies");
const lookupMember = httpsCallable(functions, "lookupMember");
const notifyDispatch = httpsCallable(functions, "notifyDispatch");
const listAllMembers = httpsCallable(functions, "listAllMembers");

const roleLabels = {
  admin: "Account Owner",
  member: "Household Member",
};

async function main() {
  await liff.init({ liffId: LIFF_ID });

  if (!liff.isLoggedIn()) {
    liff.login();
    return;
  }

  userProfile = await liff.getProfile();
  if (ADMIN_LINE_USER_TDS.includes(userProfile.userId)) {
    document.getElementById("admin-tools").style.display = "block";
  }
  const logoImg = document.getElementById("app-logo");
  logoImg.src = userProfile.pictureUrl;
  logoImg.classList.add("logo--profile");
  const staff = new URLSearchParams(location.search);
  const staffSearch = staff.get("staff");
  if (staffSearch === "1") {
    document.getElementById("step-staff-search").style.display = "block";
    document.getElementById("status").style.display = "none";

    return;
  }
  const lineIdToken = liff.getIDToken();
  const profileResponse = await getMyProfile({
    lineIdToken: lineIdToken,
  });
  console.log(profileResponse);

  //อ่านว่า "เอา profileResponse → เปิดกล่อง .data → เปิดกล่อง .success ข้างใน → เอาค่า true/false นั้นมาเช็ค"
  document.getElementById("status").textContent =
    `Hello, ${userProfile.displayName}`;

  if (profileResponse.data.success) {
    const profile = profileResponse.data.profile;
    document.getElementById("step4").style.display = "block";
    document.getElementById("result-member-code").textContent =
      "Member Code: " + profile.memberCode;
    document.getElementById("result-member-type").textContent =
      "Member Type: " +
      (profile.role === "member" ? "Household Member" : profile.memberType);
    document.getElementById("result-payment-schedule").textContent =
      "Payment Schedule: " + profile.paymentSchedule;
  } else {
    const urlParams = new URLSearchParams(location.search);
    inviteToken = urlParams.get("invite");

    if (inviteToken) {
      document.getElementById("step-invite").style.display = "block";
    } else {
      document.getElementById("step1").style.display = "flex";
    }
  }
}

main();

let memberType = null;
let userProfile = null;
let confirmationResult = null;
let corporateMode = null;
let inviteToken = null;
let previousStepId = null;

const stepDisplayTypes = {
  step1: "flex",
  "step-guide": "block",
  "step-invite": "block",
  step2: "block",
  step3: "block",
  step4: "block",
  "step-myprofile": "flex",
  "step-staff-search": "block",
  "step-all-members": "block",
  "step-member-detail": "flex",
};

function findVisibleStepId() {
  const candidateIds = [
    "step1",
    "step-guide",
    "step-invite",
    "step2",
    "step3",
    "step4",
    "step-staff-search",
    "step-all-members",
    "step-member-detail",
  ];
  return (
    candidateIds.find(
      (id) => document.getElementById(id).style.display !== "none",
    ) || null
  );
}

function hideAllSteps() {
  document.getElementById("step1").style.display = "none";
  document.getElementById("step-guide").style.display = "none";
  document.getElementById("step-invite").style.display = "none";
  document.getElementById("step2").style.display = "none";
  document.getElementById("step3").style.display = "none";
  document.getElementById("step4").style.display = "none";
  document.getElementById("step-myprofile").style.display = "none";
  document.getElementById("step-staff-search").style.display = "none";
  document.getElementById("step-all-members").style.display = "none";
  document.getElementById("step-member-detail").style.display = "none";
}

//ใช้ร่วมกันทุกปุ่ม "ย้อนกลับ" ในแอป — กลับไปหน้าที่เปิดอยู่ก่อนหน้านี้ (previousStepId)
function goBack() {
  if (!previousStepId) return;
  hideAllSteps();
  document.getElementById(previousStepId).style.display =
    stepDisplayTypes[previousStepId];
}

//แปลง createdAt ที่ Firestore ส่งมาเป็น {_seconds, _nanoseconds} ให้เป็นวันที่อ่านง่าย
function formatJoinedDate(createdAt) {
  if (!createdAt || !createdAt._seconds) return "";
  return new Date(createdAt._seconds * 1000).toLocaleDateString("en-US");
}

function showProfile(profileData) {
  document.getElementById("step-myprofile").style.display = "flex";
  document.getElementById("profile-name").textContent = profileData.name;
  document.getElementById("profile-category").textContent =
    profileData.category;
  document.getElementById("profile-companyname").textContent =
    profileData.companyName;
  document.getElementById("profile-email").textContent = profileData.email;
  document.getElementById("profile-line-user-id").textContent =
    profileData.lineUserId;
  document.getElementById("profile-member-code").textContent =
    profileData.memberCode;
  document.getElementById("profile-member-type").textContent =
    profileData.memberType;

  if (profileData.memberType === "individual") {
    document.getElementById("profile-role").style.display = "none";
  } else {
    document.getElementById("profile-role").textContent =
      roleLabels[profileData.role] || "";
    if (profileData.role === "admin") {
      document.getElementById("btn-invite-member").style.display = "block";
    }
  }

  document.getElementById("profile-Phone-user-number").textContent =
    profileData.phone;
  document.getElementById("profile-payment-Schedule").textContent =
    profileData.paymentSchedule;
  document.getElementById("profile-createdAt").textContent = formatJoinedDate(
    profileData.createdAt,
  );
}

document
  .getElementById("btn-individual")
  .addEventListener("click", function () {
    memberType = "individual";
    console.log(memberType);
    document.getElementById("step1").style.display = "none";
    document.getElementById("step2").style.display = "block";

    document.getElementById("input-category").innerHTML =
      "<option>Licensed Guide</option><option>Tour Leader</option><option>Travel Coordinator</option><option>Transportation</option><option>Hotel</option><option>Other</option>";
    document.getElementById("step2-title").textContent = "Your information";
  });
document.getElementById("btn-corporate").addEventListener("click", function () {
  memberType = "corporate";
  corporateMode = "create";
  console.log(memberType);
  document.getElementById("step1").style.display = "none";
  document.getElementById("step2").style.display = "block";

  document.getElementById("input-company-name").style.display = "block";
  document.getElementById("input-email").placeholder = "Company email";
  document.getElementById("input-category").innerHTML =
    "<option>Tour Company</option><option>Travel Agency</option><option>DMC</option><option>Hotel</option><option>Transportation</option><option>Other</option>";
});

document
  .getElementById("btn-show-guide")
  .addEventListener("click", function () {
    previousStepId = findVisibleStepId();
    hideAllSteps();
    document.getElementById("step-guide").style.display = "block";
  });

//ตัวช่วยส่ง OTP ให้เบอร์ phoneNumber ใช้ร่วมกันทั้งฟอร์มสมัครปกติ (step2) และฟอร์มรับเชิญ (step-invite)
async function sendOtp(phoneNumber) {
  //ตัดตัวอักษรแรกทิ้ง (ตัด 0 ออก) เหลือ 812345678 เอาไปต่อท้าย +66 ด้วยเครื่องหมาย +
  const formattedPhone = "+66" + phoneNumber.slice(1);
  //สร้างตัวจับบอทขึ้นมา1ชิ้น จากพิมพ์เขียว RecaptchaVerifierที่ firebase เตรียมไว้ให้ ต้องบอก3อย่าง "1 ใช้กับ authไหน "  "2 จะเอาไปแปะไหน"
  const recaptchaVerifier = new RecaptchaVerifier(auth, "recaptcha-container", {
    size: "invisible",
  });

  //สั่งให้ Firebase ส่ง SMS OTP จริง ไปที่เบอร์ formattedPhone โดยผ่านการตรวจสอบของ recaptchaVerifier ก่อน (กันบอทสแปม)
  confirmationResult = await signInWithPhoneNumber(
    auth,
    formattedPhone,
    recaptchaVerifier,
  );
}

document
  .getElementById("btn-step2-next")
  .addEventListener("click", async function () {
    try {
      const nameValue = document.getElementById("input-name").value;
      const phoneValue = document.getElementById("input-phone").value;
      const emailValue = document.getElementById("input-email").value;

      if (
        nameValue.trim() === "" ||
        phoneValue.trim() === "" ||
        emailValue.trim() === ""
      ) {
        showAlert("Some required fields are missing.");
        return;
      }

      if (memberType === "corporate") {
        const companyNameValue =
          document.getElementById("input-company-name").value;
        if (companyNameValue.trim() === "") {
          showAlert("Some required fields are missing.");
          return;
        }
      }

      if (memberType === "corporate") {
        const companyNameInput =
          document.getElementById("input-company-name").value;
        const lineIdToken = liff.getIDToken();

        const response = await searchCompanies({
          query: companyNameInput,
          lineIdToken: lineIdToken,
        });
        const isDuplicate = response.data.companyNames.some(
          (name) =>
            name.trim().toLowerCase() === companyNameInput.trim().toLowerCase(),
        );
        if (isDuplicate) {
          showAlert("This company is already registered.");
          return;
        }
      }

      const phoneNumber = document.getElementById("input-phone").value;
      await sendOtp(phoneNumber);
      document.getElementById("step2").style.display = "none";
      document.getElementById("step3").style.display = "block";
    } catch (error) {
      console.log(error);
      showAlert(
        "Couldn't send the verification code. Please check your phone number (e.g. 0812345678) and try again.",
      );
    }
  });

document
  .getElementById("btn-invite-next")
  .addEventListener("click", async function () {
    try {
      const inviteNameValue =
        document.getElementById("input-invite-name").value;
      const inviteReversePhoneValue =
        document.getElementById("input-invite-phone").value;

      if (
        inviteNameValue.trim() === "" ||
        inviteReversePhoneValue.trim() === ""
      ) {
        showAlert("Some required fields are missing.");
        return;
      }

      const phoneNumber = document.getElementById("input-invite-phone").value;
      await sendOtp(phoneNumber);
      document.getElementById("step-invite").style.display = "none";
      document.getElementById("step3").style.display = "block";
    } catch (error) {
      console.log(error);
      showAlert(
        "Couldn't send the verification code. Please check your phone number (e.g. 0812345678) and try again.",
      );
    }
  });

document
  .getElementById("btn-verify-otp")
  .addEventListener("click", async function () {
    try {
      // สร้างตปotpCode ให้ข้อมูลที่พิมพ์มาเก็บไว้ใน ตปotpCode
      const otpCode = document.getElementById("input-otp").value;
      //หลังจากผู้ใช้งานกด ยืนยัน ดึงรหัส OTP ที่พิม (otpCode)ส่งไปเช็คกับFirebase ถ้าถูกจะได้ผู้ใช้ที่ยืนยันเบอร์แล้วเก็บไว้ใน result แต่หากผิดจะจับ catch
      const result = await confirmationResult.confirm(otpCode);
      const lineIdToken = liff.getIDToken();

      let response;
      if (inviteToken) {
        //มาจากการกดลิงก์เชิญ — ไม่ผ่าน completeRegistration แต่ไปผูกเข้าบริษัทที่มีอยู่แล้วผ่าน claimInvite แทน
        response = await claimInvite({
          inviteToken: inviteToken,
          name: document.getElementById("input-invite-name").value,
          lineIdToken: lineIdToken,
        });
      } else {
        const formData = {
          //มาจากตัวแปร JS ที่มีอยู่แล้ว เช่น memberType: memberType, — เอาค่าตัวแปรที่ประกาศไว้ข้างบนมาใส่ตรงๆ
          memberType: memberType,
          //มาจากค่าที่ผู้ใช้พิมพ์ในกล่อง input เช่น companyName: document.getElementById("input-company-name").value, — ไปหยิบค่าจาก element ที่มี id นั้นๆ
          name: document.getElementById("input-name").value,
          category: document.getElementById("input-category").value,
          email: document.getElementById("input-email").value,
          companyName: document.getElementById("input-company-name").value,
          corporateMode: corporateMode,
        };
        response = await completeRegistration({
          ...formData,
          lineIdToken: lineIdToken,
        });
      }

      if (response.data.success) {
        document.getElementById("step3").style.display = "none";
        document.getElementById("step4").style.display = "block";
        document.getElementById("result-member-code").textContent =
          "Member Code: " + response.data.memberCode;

        if (inviteToken) {
          document.getElementById("result-member-type").textContent =
            "Member Type: Household Member";
        } else {
          document.getElementById("result-member-type").textContent =
            "Member Type: " + memberType;
          document.getElementById("result-payment-schedule").textContent =
            "Payment Schedule: " +
            (memberType === "corporate"
              ? "Monthly Settlement"
              : "Within 24 Hours");
        }
      } else if (response.data.reason === "company_already_exists") {
        showAlert(
          "This company is already registered. Please ask your company's admin to send you an invite link instead of creating a new account.",
        );
      } else {
        showAlert(
          "Reason: " +
            response.data.reason +
            "/" +
            JSON.stringify(response.data.lineData),
        );
      }
    } catch (error) {
      console.log(error);
      showAlert(
        "Incorrect or expired code. Please check the code and try again.",
      );
    }
  });

function showAlert(message) {
  document.getElementById("message-alert").textContent = message;
  document.getElementById("custom-alert").style.display = "flex";
}

document.getElementById("btn-alert").addEventListener("click", function () {
  document.getElementById("custom-alert").style.display = "none";
});
document
  .getElementById("btn-save-contact")
  .addEventListener("click", async function () {
    document.getElementById("doctor2go-phone").textContent = DOCTOR2GO_PHONE;
    document.getElementById("doctor2go-phone").style.display = "block";
    document.getElementById("link-call").href = "tel:" + DOCTOR2GO_PHONE;
    document.getElementById("link-call").style.display = "block";

    await navigator.clipboard.writeText(DOCTOR2GO_PHONE);
    showAlert("Doctor2Go number copied");
  });
document
  .getElementById("app-logo")
  .addEventListener("click", async function () {
    if (document.getElementById("step-myprofile").style.display !== "none") {
      return;
    }
    const lineIdToken = liff.getIDToken();
    const profileResponse = await getMyProfile({ lineIdToken: lineIdToken });
    if (!profileResponse.data.success) {
      showAlert("Please finish registering first.");
      return;
    }
    previousStepId = "step4";
    hideAllSteps();
    showProfile(profileResponse.data.profile);
    document.getElementById("btn-back-to-app").style.display = previousStepId
      ? "block"
      : "none";
  });

document
  .getElementById("btn-search-member")
  .addEventListener("click", function () {
    previousStepId = findVisibleStepId();
    hideAllSteps();
    document.getElementById("step-staff-search").style.display = "block";
    document.getElementById("btn-back-to-app").style.display = "block";
  });

document
  .getElementById("btn-back-to-app")
  .addEventListener("click", goBack);

document
  .getElementById("btn-back-from-all-members")
  .addEventListener("click", goBack);

document
  .getElementById("btn-back-from-member-detail")
  .addEventListener("click", goBack);

document
  .getElementById("btn-back-from-guide")
  .addEventListener("click", goBack);

let companySearchTimeout = null;

document
  .getElementById("input-company-name")
  .addEventListener("input", function () {
    clearTimeout(companySearchTimeout);

    const query = this.value;
    const suggestionsBox = document.getElementById("company-suggestions");

    if (query.trim().length === 0) {
      suggestionsBox.style.display = "none";
      suggestionsBox.innerHTML = "";
      return;
    }

    companySearchTimeout = setTimeout(async () => {
      const lineIdToken = liff.getIDToken();
      const response = await searchCompanies({
        query: query,
        lineIdToken: lineIdToken,
      });

      suggestionsBox.innerHTML = "";

      if (response.data.success && response.data.companyNames.length > 0) {
        response.data.companyNames.forEach((name) => {
          const item = document.createElement("div");
          item.className = "suggestion-item";
          item.textContent = name;
          suggestionsBox.appendChild(item);
        });
        suggestionsBox.style.display = "block";
      } else {
        suggestionsBox.style.display = "none";
      }
    }, 300);
  });

document
  .getElementById("company-suggestions")
  .addEventListener("mousedown", function (event) {
    if (!event.target.classList.contains("suggestion-item")) return;
    document.getElementById("input-company-name").value =
      event.target.textContent;
    this.style.display = "none";
    this.innerHTML = "";
  });

let staffSearchTimeout = null;
document
  .getElementById("input-staff-query")
  .addEventListener("input", function () {
    clearTimeout(staffSearchTimeout);

    const query = this.value;
    const resultsBox = document.getElementById("staff-search-results");

    if (query.trim().length === 0) {
      resultsBox.innerHTML = "";
      return;
    }

    staffSearchTimeout = setTimeout(async () => {
      const lineIdToken = liff.getIDToken();
      const response = await lookupMember({
        query: query,
        lineIdToken: lineIdToken,
      });

      resultsBox.innerHTML = "";

      if (!response.data.success) {
        showAlert("Search failed: " + response.data.reason);
        return;
      }

      if (response.data.members.length === 0) {
        const noResults = document.createElement("p");
        noResults.textContent = "No member found.";
        resultsBox.appendChild(noResults);
        return;
      }

      response.data.members.forEach((member) => {
        const card = document.createElement("div");
        card.className = "staff-result-card";

        const nameLine = document.createElement("p");
        nameLine.textContent = "Name: " + member.name;
        card.appendChild(nameLine);

        const phoneLine = document.createElement("p");
        phoneLine.textContent = "Phone: " + member.phone;
        card.appendChild(phoneLine);

        const codeLine = document.createElement("p");
        codeLine.textContent = "Member Code: " + member.memberCode;
        card.appendChild(codeLine);

        const typeLine = document.createElement("p");
        typeLine.textContent =
          "Member Type: " +
          (member.role === "member" ? "Household Member" : member.memberType);
        card.appendChild(typeLine);

        if (member.companyName) {
          const companyLine = document.createElement("p");
          companyLine.textContent = "Company: " + member.companyName;
          card.appendChild(companyLine);
        }

        const locationInput = document.createElement("input");
        locationInput.type = "text";
        locationInput.placeholder = "Location (optional)";
        card.appendChild(locationInput);

        const dispatchButton = document.createElement("button");
        dispatchButton.textContent = "Notify Dispatch";
        dispatchButton.addEventListener("click", async () => {
          dispatchButton.disabled = true;
          try {
            const lineIdToken = liff.getIDToken();
            const dispatchResponse = await notifyDispatch({
              targetLineUserId: member.lineUserId,
              location: locationInput.value,
              lineIdToken: lineIdToken,
            });

            if (dispatchResponse.data.success) {
              showAlert("Notification sent to " + member.name + ".");
            } else {
              showAlert(
                "Failed to send: " +
                  dispatchResponse.data.reason +
                  " " +
                  (dispatchResponse.data.pushError || ""),
              );
              dispatchButton.disabled = false;
            }
          } catch (error) {
            console.log(error);
            showAlert("Failed to send. Please try again.");
            dispatchButton.disabled = false;
          }
        });
        card.appendChild(dispatchButton);

        resultsBox.appendChild(card);
      });
    }, 100);
  });

document
  .getElementById("input-company-name")
  .addEventListener("blur", function () {
    setTimeout(() => {
      document.getElementById("company-suggestions").style.display = "none";
    }, 150);
  });

document
  .getElementById("btn-invite-member")
  .addEventListener("click", async function () {
    try {
      const lineIdToken = liff.getIDToken();
      const response = await createInvite({ lineIdToken: lineIdToken });

      if (response.data.success) {
        const inviteLink = `https://liff.line.me/${LIFF_ID}?invite=${response.data.inviteToken}`;
        document.getElementById("invite-link").textContent = inviteLink;
        document.getElementById("invite-link").style.display = "block";
        await navigator.clipboard.writeText(inviteLink);
        showAlert("Invite link copied. Send it to your new member.");
      } else {
        showAlert("Could not create an invite link: " + response.data.reason);
      }
    } catch (error) {
      console.log(error);
      showAlert("Couldn't create an invite link. Please try again.");
    }
  });
let allMembersData = [];
let allMembersSortOrder = "newest";
let allMembersTypeFilter = "all";

document
  .getElementById("btn-all-members")
  .addEventListener("click", async function () {
    previousStepId = findVisibleStepId();
    hideAllSteps();
    document.getElementById("step-all-members").style.display = "block";

    //รีเซ็ตตัวกรองทุกครั้งที่เปิดหน้านี้ใหม่ ให้เริ่มจากมุมมองเดียวกันเสมอ
    document.getElementById("input-all-members-query").value = "";
    allMembersSortOrder = "newest";
    allMembersTypeFilter = "all";
    document.getElementById("btn-sort-all-members").textContent =
      "Newest first";
    document
      .querySelectorAll("#all-members-filters button.active")
      .forEach((btn) => btn.classList.remove("active"));
    document.getElementById("btn-filter-all").classList.add("active");

    document.getElementById("all-members-count").textContent = "Loading...";
    document.getElementById("all-members-list").innerHTML = "";

    const lineIdToken = liff.getIDToken();
    const response = await listAllMembers({ lineIdToken: lineIdToken });

    if (!response.data.success) {
      showAlert("Could not load members: " + response.data.reason);
      allMembersData = [];
      renderAllMembersList();
      return;
    }

    allMembersData = response.data.members;
    renderAllMembersList();
  });

//กรอง + เรียงข้อมูลที่ดึงมาแล้ว (allMembersData) ตามค่าค้นหา/ตัวกรอง/ลำดับปัจจุบัน แล้ววาดลิสต์ใหม่
//ทำฝั่ง client ล้วนๆ ไม่ยิง request ซ้ำทุกครั้งที่พิมพ์ เพราะข้อมูลทั้งหมดถูกดึงมาครั้งเดียวตอนเปิดหน้าแล้ว
function renderAllMembersList() {
  const query = document
    .getElementById("input-all-members-query")
    .value.trim()
    .toLowerCase();

  let list = allMembersData.filter((member) => {
    if (
      allMembersTypeFilter !== "all" &&
      member.memberType !== allMembersTypeFilter
    ) {
      return false;
    }
    if (!query) return true;
    return (
      (member.name || "").toLowerCase().includes(query) ||
      (member.phone || "").toLowerCase().includes(query) ||
      (member.memberCode || "").toLowerCase().includes(query)
    );
  });

  list = list.slice().sort((a, b) => {
    const aTime = a.createdAt ? a.createdAt._seconds : 0;
    const bTime = b.createdAt ? b.createdAt._seconds : 0;
    return allMembersSortOrder === "newest" ? bTime - aTime : aTime - bTime;
  });

  document.getElementById("all-members-count").textContent =
    `Showing ${list.length} of ${allMembersData.length} members`;

  const listBox = document.getElementById("all-members-list");
  listBox.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("p");
    empty.className = "all-members-empty";
    empty.textContent = "No members match your search.";
    listBox.appendChild(empty);
    return;
  }

  list.forEach((member) => {
    const row = document.createElement("div");
    row.className = "member-row";

    const info = document.createElement("div");

    const nameLine = document.createElement("p");
    nameLine.className = "member-row-name";
    nameLine.textContent = member.name;
    info.appendChild(nameLine);

    const tags = document.createElement("div");
    tags.className = "member-row-tags";

    const badge = document.createElement("span");
    badge.className = "member-row-badge";
    badge.textContent =
      member.memberType === "individual"
        ? "Individual"
        : roleLabels[member.role] || member.role;
    tags.appendChild(badge);

    const code = document.createElement("span");
    code.className = "member-row-code";
    code.textContent = member.memberCode;
    tags.appendChild(code);

    info.appendChild(tags);

    if (member.companyName) {
      const companyLine = document.createElement("p");
      companyLine.className = "member-row-company";
      companyLine.textContent = member.companyName;
      info.appendChild(companyLine);
    }

    row.appendChild(info);

    const joined = document.createElement("div");
    joined.className = "member-row-joined";

    const joinedLabel = document.createElement("p");
    joinedLabel.className = "member-row-joined-label";
    joinedLabel.textContent = "Joined";
    joined.appendChild(joinedLabel);

    const joinedValue = document.createElement("p");
    joinedValue.className = "member-row-joined-value";
    joinedValue.textContent = formatJoinedDate(member.createdAt);
    joined.appendChild(joinedValue);

    row.appendChild(joined);

    row.addEventListener("click", () => {
      previousStepId = "step-all-members";
      hideAllSteps();
      showMemberDetail(member);
    });

    listBox.appendChild(row);
  });
}

//เติมข้อมูลสมาชิก 1 คนลงในหน้ารายละเอียด — ใช้ id รูปแบบเดียวกับหน้า Profile ของตัวเอง (#profile-*)
//แค่เปลี่ยน prefix เป็น #detail-* เพื่อให้ใช้ CSS ชุดเดียวกันได้ (ดู .profile-fields ใน style.css)
function showMemberDetail(member) {
  document.getElementById("step-member-detail").style.display = "flex";

  document.getElementById("detail-name").textContent = member.name;
  document.getElementById("detail-member-code").textContent =
    member.memberCode;
  document.getElementById("detail-member-type").textContent =
    member.memberType === "individual" ? "Individual" : "Corporate";

  if (member.memberType === "individual") {
    document.getElementById("detail-role").style.display = "none";
  } else {
    document.getElementById("detail-role").style.display = "block";
    document.getElementById("detail-role").textContent =
      roleLabels[member.role] || "";
  }

  document.getElementById("detail-category").textContent =
    member.category || "";

  if (member.companyName) {
    document.getElementById("detail-companyname").style.display = "block";
    document.getElementById("detail-companyname").textContent =
      member.companyName;
  } else {
    document.getElementById("detail-companyname").style.display = "none";
  }

  document.getElementById("detail-phone").textContent = member.phone || "";
  document.getElementById("detail-email").textContent = member.email || "";
  document.getElementById("detail-payment-schedule").textContent =
    member.paymentSchedule || "";
  document.getElementById("detail-createdat").textContent = formatJoinedDate(
    member.createdAt,
  );
  document.getElementById("detail-line-user-id").textContent =
    member.lineUserId || "";
}

document
  .getElementById("input-all-members-query")
  .addEventListener("input", renderAllMembersList);

document
  .getElementById("btn-sort-all-members")
  .addEventListener("click", function () {
    allMembersSortOrder =
      allMembersSortOrder === "newest" ? "oldest" : "newest";
    this.textContent =
      allMembersSortOrder === "newest" ? "Newest first" : "Oldest first";
    renderAllMembersList();
  });

function setAllMembersFilter(filterValue, activeButton) {
  allMembersTypeFilter = filterValue;
  document
    .querySelectorAll("#all-members-filters button.active")
    .forEach((btn) => btn.classList.remove("active"));
  activeButton.classList.add("active");
  renderAllMembersList();
}

document
  .getElementById("btn-filter-all")
  .addEventListener("click", function () {
    setAllMembersFilter("all", this);
  });
document
  .getElementById("btn-filter-individual")
  .addEventListener("click", function () {
    setAllMembersFilter("individual", this);
  });
document
  .getElementById("btn-filter-corporate")
  .addEventListener("click", function () {
    setAllMembersFilter("corporate", this);
  });

document.body.addEventListener("touchstart", function () {}, false);
