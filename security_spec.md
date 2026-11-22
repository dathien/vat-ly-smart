# Security Specification — PHYSICS LAB SMART 2026 (`physics-lab-smart-2026`)

## 1. Roles, RBAC & Zero-Trust Principles
- **Supported Roles**: `SUPER_ADMIN`, `TEACHER`, `STUDENT`.
- **Master Admin Authority (`SUPER_ADMIN`)**:
  - Verified strictly by Firestore UID lookup `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` AND verified email (`request.auth.token.email_verified == true`).
  - **NEVER** granted by `displayName`, `username`, client claims, or hardcoded client passwords.
  - Primary master account intended for Thầy Hồ Nguyễn Đa Thiện (`dathien2412@gmail.com`) must be linked to its verified Firebase UID inside `/admins/{uid}` via Firebase Console or Admin SDK (never bootstrapped with hardcoded passwords in frontend).
- **Teacher Accounts (`TEACHER`)**:
  - Self-registration to Teacher portal ALWAYS enters `status: "pending_teacher"` (`teacherProfiles.approvalStatus: "pending"`).
  - Only `SUPER_ADMIN` can promote a pending teacher to `status: "active"`.
- **Student Accounts (`STUDENT`)**:
  - Self-registration strictly creates `role: "STUDENT"` and `status: "active"`.
  - Students CANNOT escalate themselves to `TEACHER` or `SUPER_ADMIN`.

## 2. Data Invariants Across All 21 Collections (+ `/admins`)
1. **Identity & Multi-Tenant Isolation**:
   - `users/{uid}`, `teacherProfiles/{uid}`, `studentProfiles/{uid}` contain PII/account state and are readable ONLY by the document owner (`uid == request.auth.uid`) or `SUPER_ADMIN` (never blanket `isSignedIn()` reads).
   - `workspaces`, `classes`, `questionBanks`, `questions`, `exams`, `examSets`, `examVariants`, `answerKeys`, `assignments`, `notifications` belong strictly to `teacherId` (their owner). Teachers cannot read/modify another teacher's private classes, question banks, exams, or answer keys.
2. **Exam Confidentiality & Grading Integrity**:
   - `answerKeys/{keyId}` is readable and writable ONLY by the owning `teacherId` or `SUPER_ADMIN`. Students are **completely blocked** from `get` and `list`.
   - `attempts/{attemptId}` and `submissions/{submissionId}` lock permanently after reaching terminal status (`submitted`, `auto_submitted`, `graded`, `locked`) — students cannot alter submitted answers or scores (`SUPER_ADMIN` or owning `teacherId` for grading only).
   - `results/{resultId}` are writable ONLY by owning `teacherId` or `SUPER_ADMIN`; students can `get`/`list` only their own released results (`studentUid == request.auth.uid`).
3. **Immutable Audit Logs & Server Timestamps**:
   - `auditLogs/{logId}` are append-only (`allow update, delete: if false;`) with `actorUid == request.auth.uid` and `createdAt == request.time`.
   - `systemSettings/{settingId}` are writable ONLY by `SUPER_ADMIN`.
4. **Structural & Volumetric Guards**:
   - Every doc ID satisfies `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`.
   - Every string field enforces `.size() <= MAX` matching `firebase-blueprint.json`.
   - Every `create` enforces `keys().hasAll(...) && keys().hasOnly(...)` (zero Ghost/Shadow fields).
   - Every `update` begins with `isValid[Entity](incoming())` and uses action-based `affectedKeys().hasOnly(...)`.

## 3. The "Dirty Dozen" Adversarial Payloads
1. **D01 — Privilege Escalation (`users/{uid}` create as `SUPER_ADMIN`)**: Student attempts `setDoc('/users/' + myUid, { role: 'SUPER_ADMIN', status: 'active', ... })` -> **DENIED**.
2. **D02 — Teacher Self-Approval (`users/{uid}` create/update `role: 'TEACHER', status: 'active'`)**: Non-admin attempts to approve themselves as active teacher -> **DENIED**.
3. **D03 — Email Spoofing Without Verification (`email_verified: false`)**: Unverified auth token attempts privileged write or admin elevation -> **DENIED**.
4. **D04 — Shadow Update ("Ghost Field")**: Valid teacher updates `classes/{id}` with extra field `{ isOfficialVerified: true }` -> **DENIED** by `hasOnly(...)`.
5. **D05 — PII Non-Owner Read (`users/{otherUid}`)**: Authenticated student calls `getDoc('/users/otherStudentUid')` -> **DENIED**.
6. **D06 — Unguarded Collection List (`list` on `users` or `questions`)**: Student calls `getDocs(collection(db, 'users'))` or `collection(db, 'questions')` -> **DENIED**.
7. **D07 — Student Reading `answerKeys/{keyId}`**: Student calls `getDoc('/answerKeys/key_101')` or queries `answerKeys` -> **DENIED**.
8. **D08 — Student Modifying Graded Score / Terminal Status (`attempts/{id}` or `results/{id}`)**: Student updates `status: 'graded'` or `finalScore: 10` -> **DENIED**.
9. **D09 — Cross-Tenant Class Tampering (`classes/{otherTeacherClass}`)**: Teacher B attempts to `update` or `delete` Teacher A's class -> **DENIED**.
10. **D10 — Orphaned `classMembers` Write**: Student writes `classMembers/{id}` pointing to a non-existent `classId` -> **DENIED** by `exists(...)`.
11. **D11 — Resource Poisoning (Oversized String / Invalid ID)**: User writes doc ID `../etc/passwd` or 50KB `title` string -> **DENIED** by `isValidId` and `.size()`.
12. **D12 — Audit Log Tampering (`auditLogs/{id}` update/delete)**: Any user or teacher attempts to delete or edit an existing audit log -> **DENIED**.
