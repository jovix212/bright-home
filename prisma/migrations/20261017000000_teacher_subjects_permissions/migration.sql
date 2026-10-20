CREATE TABLE "TeacherSubject" (
  "teacherId" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  CONSTRAINT "TeacherSubject_pkey" PRIMARY KEY ("teacherId", "subjectId"),
  CONSTRAINT "TeacherSubject_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeacherSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TeacherSubject_subjectId_idx" ON "TeacherSubject"("subjectId");
INSERT INTO "TeacherSubject" ("teacherId", "subjectId")
SELECT r."teacherId", p."subjectId" FROM "TeacherSubjectRate" r JOIN "FeePlan" p ON p.id = r."feePlanId"
UNION SELECT a."teacherId", e."subjectId" FROM "TeachingAssignment" a JOIN "StudentEnrollment" e ON e.id = a."enrollmentId"
ON CONFLICT DO NOTHING;
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:teacher.assign','teacher.assign','Assign teaching students','Assign or transfer subject enrolments between teachers','teachers',3,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:teacher.rules.manage','teacher.rules.manage','Manage pay rules','Set dated salary arrangements and subject commissions','teachers',4,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:teacher.statement.manage','teacher.statement.manage','Approve earnings & record payouts','Approve statements, add corrections and record completed teacher payouts','teachers',5,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:teacher.collection.manage','teacher.collection.manage','Record teacher handovers','Record verified money handed from teachers to the centre','teachers',6,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:student.subject.manage','student.subject.manage','Manage student subjects','Assign subjects and change enrolment dates','students',4,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:student.progress','student.progress','Advance students by one year','Preview and advance subjects to the next form with dated teacher carry-forward','students',5,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES ('tuition:fee.manage','fee.manage','Manage subject fees','Edit subjects and dated prices for each school form','settings',2,false) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
INSERT INTO "RolePermission" (id,role,"permissionId")
SELECT old.role || ':' || p.key, old.role, p.id FROM "RolePermission" old JOIN "Permission" legacy ON legacy.id=old."permissionId" CROSS JOIN "Permission" p
WHERE legacy.key='teacher.manage' AND p.key IN ('teacher.assign','teacher.rules.manage','teacher.statement.manage','teacher.collection.manage','teacher.view')
ON CONFLICT DO NOTHING;
UPDATE "Permission" SET label='Manage teacher profiles & subjects', description='Add or edit teachers, teaching periods and subject tags' WHERE key='teacher.manage';
UPDATE "Permission" SET label='Activate / deactivate students', description='Change whether a student is active' WHERE key='student.delete';
UPDATE "Permission" SET label='Export reports & records', description='Download authorised reports and records as Excel, CSV or printable PDF' WHERE key='data.export';
