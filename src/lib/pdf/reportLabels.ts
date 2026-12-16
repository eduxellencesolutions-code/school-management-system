export type ReportLang = 'en' | 'fr' | 'es'

export function normalizeLang(l?: string | null): ReportLang {
  return l === 'fr' || l === 'es' ? l : 'en'
}

const EN = {
  dateLocale: 'en-NG',
  reportTitle: 'ACADEMIC REPORT SHEET',
  name: 'Name', admissionNo: 'Admission No.', gender: 'Gender', male: 'Male', female: 'Female', other: 'Other',
  className: 'Class', termSession: 'Term / Session', position: 'Position',
  positionOf: (p: number | string, n: number) => `${p} of ${n}`,
  subject: 'Subject', total: 'Total', grd: 'Grd', score: 'Score', max: 'Max',
  grandTotal: 'Grand Total', average: 'Average', grade: 'Grade',
  classSize: 'Class Size', classAvgTotal: 'Class Avg. Total',
  present: 'Present', absent: 'Absent', totalDays: 'Total Days', attendancePct: 'Attendance %',
  teacherRemark: "CLASS TEACHER'S REMARK",
  principalDefault: 'PRINCIPAL',
  signatoryRemark: (title: string) => `${title.toUpperCase()}'S REMARK`,
  classTeacherSig: "Class Teacher's Signature", classTeacher: 'Class Teacher',
  headTeacher: 'Head Teacher',
  signatorySig: (title: string) => `${title}'s Signature`,
  notSigned: 'Not yet signed',
  generatedLine: (id: string | undefined, date: string) => `${id ? `Report ID: ${id} · ` : ''}Generated ${date}`,
  colNo: '#', colStudent: 'Student', colAdm: 'Adm. No', colTotal: 'Total', colAverage: 'Average', colGrade: 'Grade', colPos: 'Pos.',
  subjectTotal: 'Total', sheetName: 'Broadsheet',
  broadsheetTitle: (group: string, term: string) => `${group} — ${term} Result Broadsheet`,
  fileBroadsheet: 'Broadsheet', fileCards: 'ResultCards', fileCard: 'report_card',
  slipName: 'Name', slipAdm: 'Admission No.', slipPortal: 'Portal', slipCode: 'ACTIVATION CODE',
  slipExpires: (d: string) => `Expires ${d}`,
  slipInstructions: 'Visit the portal, enter your admission number and this code, then set your password. This code is single-use and cannot be reused once activated.',
  slipFooter: (n: number, d: string) => `${n} activation slip(s) generated ${d} · Keep these codes confidential — each is valid for one student only.`,
}
export type ReportLabels = typeof EN

const FR: ReportLabels = {
  dateLocale: 'fr-FR',
  reportTitle: 'BULLETIN DE NOTES',
  name: 'Nom', admissionNo: "N° d'admission", gender: 'Sexe', male: 'Masculin', female: 'Féminin', other: 'Autre',
  className: 'Classe', termSession: 'Trimestre / Année', position: 'Rang',
  positionOf: (p, n) => `${p} sur ${n}`,
  subject: 'Matière', total: 'Total', grd: 'Note', score: 'Note', max: 'Max',
  grandTotal: 'Total général', average: 'Moyenne', grade: 'Mention',
  classSize: 'Effectif de la classe', classAvgTotal: 'Total moyen de la classe',
  present: 'Présent', absent: 'Absent', totalDays: 'Jours au total', attendancePct: 'Assiduité %',
  teacherRemark: 'APPRÉCIATION DU TITULAIRE',
  principalDefault: "CHEF D'ÉTABLISSEMENT",
  signatoryRemark: (title) => `APPRÉCIATION : ${title.toUpperCase()}`,
  classTeacherSig: 'Signature du titulaire', classTeacher: 'Titulaire de classe',
  headTeacher: "Chef d'établissement",
  signatorySig: (title) => `Signature : ${title}`,
  notSigned: 'Non signé',
  generatedLine: (id, date) => `${id ? `Réf. bulletin : ${id} · ` : ''}Généré le ${date}`,
  colNo: 'N°', colStudent: 'Élève', colAdm: "N° d'adm.", colTotal: 'Total', colAverage: 'Moyenne', colGrade: 'Mention', colPos: 'Rang',
  subjectTotal: 'Total', sheetName: 'Tableau',
  broadsheetTitle: (group, term) => `${group} — ${term} Tableau des résultats`,
  fileBroadsheet: 'TableauResultats', fileCards: 'Bulletins', fileCard: 'bulletin',
  slipName: 'Nom', slipAdm: "N° d'admission", slipPortal: 'Portail', slipCode: "CODE D'ACTIVATION",
  slipExpires: (d) => `Expire le ${d}`,
  slipInstructions: "Rendez-vous sur le portail, saisissez votre numéro d'admission et ce code, puis définissez votre mot de passe. Ce code est à usage unique et ne peut plus être utilisé une fois activé.",
  slipFooter: (n, d) => `${n} fiche(s) d'activation générée(s) le ${d} · Gardez ces codes confidentiels — chacun n'est valable que pour un seul étudiant.`,
}

const ES: ReportLabels = {
  dateLocale: 'es-ES',
  reportTitle: 'BOLETÍN DE CALIFICACIONES',
  name: 'Nombre', admissionNo: 'N.º de admisión', gender: 'Sexo', male: 'Masculino', female: 'Femenino', other: 'Otro',
  className: 'Clase', termSession: 'Trimestre / Año', position: 'Puesto',
  positionOf: (p, n) => `${p} de ${n}`,
  subject: 'Asignatura', total: 'Total', grd: 'Cal.', score: 'Nota', max: 'Máx.',
  grandTotal: 'Total general', average: 'Promedio', grade: 'Calificación',
  classSize: 'Tamaño de la clase', classAvgTotal: 'Total medio de la clase',
  present: 'Presente', absent: 'Ausente', totalDays: 'Días totales', attendancePct: 'Asistencia %',
  teacherRemark: 'OBSERVACIÓN DEL TUTOR',
  principalDefault: 'DIRECTOR',
  signatoryRemark: (title) => `OBSERVACIÓN: ${title.toUpperCase()}`,
  classTeacherSig: 'Firma del tutor', classTeacher: 'Tutor de clase',
  headTeacher: 'Director',
  signatorySig: (title) => `Firma: ${title}`,
  notSigned: 'Sin firmar',
  generatedLine: (id, date) => `${id ? `Ref. boletín: ${id} · ` : ''}Generado el ${date}`,
  colNo: 'N.º', colStudent: 'Estudiante', colAdm: 'N.º adm.', colTotal: 'Total', colAverage: 'Promedio', colGrade: 'Calificación', colPos: 'Puesto',
  subjectTotal: 'Total', sheetName: 'Cuadro',
  broadsheetTitle: (group, term) => `${group} — ${term} Cuadro de resultados`,
  fileBroadsheet: 'CuadroResultados', fileCards: 'Boletines', fileCard: 'boletin',
  slipName: 'Nombre', slipAdm: 'N.º de admisión', slipPortal: 'Portal', slipCode: 'CÓDIGO DE ACTIVACIÓN',
  slipExpires: (d) => `Caduca el ${d}`,
  slipInstructions: 'Acceda al portal, introduzca su número de admisión y este código, y luego establezca su contraseña. Este código es de un solo uso y no puede reutilizarse una vez activado.',
  slipFooter: (n, d) => `${n} hoja(s) de activación generada(s) el ${d} · Mantenga estos códigos confidenciales — cada uno es válido para un solo estudiante.`,
}

export function getReportLabels(lang?: string | null): ReportLabels {
  const l = normalizeLang(lang)
  return l === 'fr' ? FR : l === 'es' ? ES : EN
}