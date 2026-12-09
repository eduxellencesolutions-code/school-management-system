const fs = require("fs");

function merge(a, b) {
  for (const k of Object.keys(b)) {
    if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k])) a[k] = merge(a[k] || {}, b[k]);
    else if (!(k in a)) a[k] = b[k];
  }
  return a;
}

const EN = {
  hero: {
    badge: "Free to start for schools — no credit card required",
    title1: "The academic operating system",
    title2: "for modern education institutions",
    sub: "Manage students, academic structures, courses, registration, results, attendance, fees, communication and institutional workflows from one connected platform — built for schools and higher institutions alike.",
    startFree: "Start for free", exploreHE: "Explore Higher Education"
  },
  audience: { schools: "Schools", universities: "Universities", polytechnics: "Polytechnics", colleges: "Colleges of Education", providers: "Education Providers" },
  platform: {
    title: "One platform. Different institutions.",
    sub: "The same connected core — academic structure, records, approvals and reporting — adapts to how a school runs a term and how a university runs a semester.",
    heLabel: "Higher Institutions",
    schoolItems: ["Admissions & student records", "Classes & subjects", "Scores, results & report cards", "Attendance & homework", "Fee ledger", "Parent portal", "Promotion engine", "Staff roles & permissions"],
    heItems: ["Faculties & departments", "Programmes & course catalogue", "Student admissions & bulk import", "Academic cohorts & curriculum versions", "Course registration & lecturer assignment", "Departmental review → Senate approval", "CGPA & academic records", "Institutional reporting"]
  },
  connected: {
    title: "Academic operations, connected",
    sub: "Not a collection of disconnected tools — one workflow, start to finish.",
    steps: ["Admission", "Onboarding", "Curriculum", "Registration", "Attendance", "Assessment", "Results", "Review", "Approval", "Academic Record"]
  },
  he: {
    badge: "HIGHER EDUCATION",
    title: "An academic operating system for universities, polytechnics and colleges",
    sub: "From faculty structure to Senate approval — the full tertiary academic lifecycle, connected.",
    pricingCta: "View Higher Institutions Pricing"
  },
  tertiary: {
    faculty: { title: "Faculty & department structure", description: "Model your institution's real academic structure — faculties, departments and programmes." },
    programmes: { title: "Programmes & course catalogue", description: "Maintain your full course catalogue with curriculum versions over time." },
    admission: { title: "Admission & bulk import", description: "Import entire cohorts with duplicate detection, or admit students one at a time." },
    cohorts: { title: "Cohorts & curriculum versions", description: "Track students through intakes, tracking which curriculum version applies to each." },
    registration: { title: "Course registration", description: "Self-service registration against deadlines, with elective groups and lecturer assignment." },
    approval: { title: "Departmental review → Senate approval", description: "A real multi-stage approval chain — departmental, faculty, registry, then Senate." },
    gpa: { title: "GPA, CGPA & academic history", description: "Automatic GPA/CGPA calculation with a full academic record per student." },
    deadlines: { title: "Registration deadlines & reminders", description: "Configurable deadlines with automated student reminders." },
    publication: { title: "Result publication & transcripts", description: "Publish results to students, with PDF export for official records." }
  },
  schoolSection: {
    title: "Everything a school needs, in one place",
    sub: "From continuous score entry to promotion decisions to parents checking results on their phone — one connected system, not a dozen spreadsheets."
  },
  features: {
    autosave: { title: "Auto-save as you type", description: "Every keystroke is saved automatically. No save button. No lost work. Ever." },
    calc: { title: "Instant calculations", description: "Totals, averages, percentages, grades, and class positions compute the moment a score is entered." },
    broadsheet: { title: "Broadsheet in one click", description: "Generate the complete class broadsheet as a formatted Excel file whenever you need it." },
    reports: { title: "Professional report cards", description: "Branded PDF report cards with your school logo, motto, and principal signature." },
    bulk: { title: "Bulk CSV upload", description: "Enrol your entire class at once by uploading a spreadsheet. Duplicates are detected automatically." },
    ai: { title: "AI-generated remarks", description: "Context-aware comments for each student — generated automatically, editable anytime." },
    attendance: { title: "Attendance tracking", description: "Mark daily attendance in seconds. Rates calculate automatically and feed straight into report cards." },
    affective: { title: "Affective & psychomotor ratings", description: "Track character and skill development — punctuality, leadership, neatness, and more — all term long." },
    homework: { title: "Homework tracking", description: "Assign homework and track submissions per student, with completion rates that show up on report cards." },
    fees: { title: "Fee ledger", description: "A real fee account per student per term — charges, payments, receipts, and outstanding balances, always accurate." },
    parent: { title: "Parent portal, no password needed", description: "Parents get a simple access code — no username, no password — to see every child's results, attendance, and homework in one place." },
    promotion: { title: "Promotion engine", description: "Set your promotion rules once, preview recommendations for the whole class, then confirm with one click — with full academic history preserved." },
    lock: { title: "Lock Results governance", description: "Publish results for parents, then formally lock them as the official record — no accidental edits after the fact." },
    roles: { title: "Staff roles & permissions", description: "Create custom roles — Bursar, Examination Officer, Academic Coordinator — and grant exactly the access each person needs." },
    announcements: { title: "Announcements", description: "Post school-wide updates to staff or parents, with automatic expiry — no more chasing people on WhatsApp." }
  },
  scale: {
    title: "Built for institutional scale",
    sub: "The infrastructure institutions actually need, not just a prettier spreadsheet.",
    items: ["Multi-tenant architecture", "Role-based permissions", "Secure institutional data isolation", "Audit trails", "Configurable academic workflows", "Institution branding", "Custom institutional domains", "Bulk operations", "Automated workflows & reminders", "Notifications", "Institutional reporting", "Secure session-based authentication"]
  },
  chaos: {
    title: "From spreadsheet chaos to a connected academic system",
    without: "Without Eduxellence", with: "With Eduxellence",
    withoutItems: ["Fragmented spreadsheets across departments", "Manual result calculations and collation", "Disconnected student records", "Registration bottlenecks every semester", "Admission data cleanup after every intake", "Missing or informal approvals", "Poor visibility into institutional status", "Manual, scattered communication"],
    withItems: ["One academic structure, one source of truth", "Results calculated and reviewed automatically", "Every student record connected end-to-end", "Self-service course registration with deadlines", "Bulk admission import with duplicate detection", "Structured review → approval workflow", "Real-time dashboards for every role", "Built-in notifications and announcements"]
  },
  ecosystem: { title: "A full feature ecosystem" },
  security: {
    title: "Security & governance",
    sub: "Institutional software needs institutional-grade data protection — not an afterthought.",
    isolation: { title: "Row-level data isolation", description: "Every institution's data is isolated at the database level — not just filtered in the app." },
    roles: { title: "Role-based permissions", description: "Granular, assignable roles — grant exactly the access each staff member needs." },
    audit: { title: "Audit trails", description: "Sensitive actions are logged with who, what and when — not just the final state." },
    lock: { title: "Lock Results governance", description: "Publish, then formally lock results as the official record — no silent edits after the fact." },
    domains: { title: "Custom institutional domains", description: "Run your portal on your own domain, with verified SSL." },
    auth: { title: "Secure authentication", description: "Session-based authentication with server-verified authorization on every request." }
  },
  pricingSection: {
    title: "Simple, transparent pricing", sub: "Choose the path that fits your institution.",
    popular: "Most popular", startFree: "Start free", getStarted: "Get started",
    heLabel: "Higher Institutions",
    heTitle: "Per-student, per-term pricing that scales with you",
    heSub: "From a single-faculty pilot to a large university, with a dedicated negotiated tier for the largest institutions.",
    heCta: "See Higher Institutions Pricing"
  },
  plans: {
    free: { name: "Free", period: "forever", description: "For teachers who want to try before they commit.", features: ["1 class", "Up to 30 students", "Auto calculations", "PDF reports", "Excel export"] },
    solo: { name: "Solo Teacher Pro", period: "per term", description: "For individual teachers managing any number of classes.", features: ["Unlimited classes", "Up to 150 students", "PDF reports", "AI remarks", "Broadsheet generation"] },
    small: { name: "Small School", period: "per term", description: "For very small schools just getting started.", features: ["Up to 100 students", "Attendance & affective/psychomotor", "Parent portal with access codes", "Promotion engine", "School logo & branding"] },
    standard: { name: "Standard School", period: "per term", description: "For growing schools — our best value per student.", features: ["Up to 300 students", "Everything in Small School", "Homework tracking", "Advanced audit logs", "Priority support"] },
    premium: { name: "Premium School", period: "per term", description: "For established schools. Capacity scales as you grow.", features: ["Up to 500 students (capacity extendable)", "Everything in Standard School", "Fee ledger with receipts", "Custom staff roles & permissions", "Dedicated support"] }
  },
  finalCta: {
    title: "Ready to modernize your institution?",
    sub: "Explore Eduxellence Results or talk to us about your institution.",
    start: "Start for free", explore: "Explore Higher Education", talk: "Talk to Eduxellence"
  },
  contactSection: {
    badge: "CONTACT & SUPPORT", title: "Need help or have a question?",
    sub: "Contact our support team for assistance, enquiries or feedback.",
    phone: "Phone", email: "Email"
  }
};

const FR = {
  hero: {
    badge: "Gratuit pour démarrer pour les écoles — sans carte bancaire",
    title1: "Le système d'exploitation académique",
    title2: "des établissements d'enseignement modernes",
    sub: "Gérez les étudiants, les structures académiques, les cours, les inscriptions, les résultats, les présences, les frais, la communication et les processus institutionnels depuis une plateforme connectée — conçue pour les écoles comme pour les établissements supérieurs.",
    startFree: "Commencer gratuitement", exploreHE: "Découvrir l'enseignement supérieur"
  },
  audience: { schools: "Écoles", universities: "Universités", polytechnics: "Écoles polytechniques", colleges: "Écoles normales", providers: "Prestataires de formation" },
  platform: {
    title: "Une plateforme. Des établissements différents.",
    sub: "Le même socle connecté — structure académique, dossiers, validations et rapports — s'adapte à la façon dont une école gère un trimestre et dont une université gère un semestre.",
    heLabel: "Établissements supérieurs",
    schoolItems: ["Admissions et dossiers des élèves", "Classes et matières", "Notes, résultats et bulletins", "Présences et devoirs", "Registre des frais de scolarité", "Portail parents", "Moteur de passage de classe", "Rôles et permissions du personnel"],
    heItems: ["Facultés et départements", "Filières et catalogue de cours", "Admissions des étudiants et import en masse", "Cohortes et versions de maquette", "Inscription aux cours et affectation des enseignants", "Revue départementale → validation du Sénat", "Moyenne cumulée et dossiers académiques", "Rapports institutionnels"]
  },
  connected: {
    title: "Des opérations académiques connectées",
    sub: "Pas un ensemble d'outils déconnectés — un seul processus, du début à la fin.",
    steps: ["Admission", "Intégration", "Maquette pédagogique", "Inscription", "Présences", "Évaluation", "Résultats", "Revue", "Validation", "Dossier académique"]
  },
  he: {
    badge: "ENSEIGNEMENT SUPÉRIEUR",
    title: "Un système d'exploitation académique pour les universités, les écoles polytechniques et les instituts",
    sub: "De la structure des facultés à la validation du Sénat — tout le cycle académique du supérieur, connecté.",
    pricingCta: "Voir les tarifs pour l'enseignement supérieur"
  },
  tertiary: {
    faculty: { title: "Structure des facultés et départements", description: "Modélisez la structure académique réelle de votre établissement — facultés, départements et filières." },
    programmes: { title: "Filières et catalogue de cours", description: "Gérez tout votre catalogue de cours avec les versions de maquette au fil du temps." },
    admission: { title: "Admission et import en masse", description: "Importez des promotions entières avec détection des doublons, ou admettez les étudiants un par un." },
    cohorts: { title: "Cohortes et versions de maquette", description: "Suivez les étudiants par promotion et sachez quelle version de maquette s'applique à chacun." },
    registration: { title: "Inscription aux cours", description: "Inscription en libre-service selon les échéances, avec groupes d'options et affectation des enseignants." },
    approval: { title: "Revue départementale → validation du Sénat", description: "Une vraie chaîne de validation en plusieurs étapes — département, faculté, scolarité, puis Sénat." },
    gpa: { title: "Moyenne, moyenne cumulée et historique académique", description: "Calcul automatique de la moyenne et de la moyenne cumulée, avec un dossier académique complet par étudiant." },
    deadlines: { title: "Échéances d'inscription et rappels", description: "Échéances configurables avec rappels automatiques aux étudiants." },
    publication: { title: "Publication des résultats et relevés de notes", description: "Publiez les résultats aux étudiants, avec export PDF pour les documents officiels." }
  },
  schoolSection: {
    title: "Tout ce dont une école a besoin, au même endroit",
    sub: "De la saisie continue des notes aux décisions de passage, jusqu'aux parents qui consultent les résultats sur leur téléphone — un seul système connecté, pas une dizaine de tableurs."
  },
  features: {
    autosave: { title: "Enregistrement automatique pendant la saisie", description: "Chaque frappe est enregistrée automatiquement. Pas de bouton d'enregistrement. Aucun travail perdu. Jamais." },
    calc: { title: "Calculs instantanés", description: "Totaux, moyennes, pourcentages, mentions et rangs se calculent dès qu'une note est saisie." },
    broadsheet: { title: "Tableau récapitulatif en un clic", description: "Générez le tableau récapitulatif complet de la classe au format Excel quand vous le souhaitez." },
    reports: { title: "Bulletins professionnels", description: "Bulletins PDF personnalisés avec le logo de votre école, sa devise et la signature du chef d'établissement." },
    bulk: { title: "Import CSV en masse", description: "Inscrivez toute votre classe d'un coup en important un tableur. Les doublons sont détectés automatiquement." },
    ai: { title: "Appréciations générées par l'IA", description: "Des commentaires adaptés à chaque élève — générés automatiquement, modifiables à tout moment." },
    attendance: { title: "Suivi des présences", description: "Faites l'appel en quelques secondes. Les taux se calculent automatiquement et alimentent directement les bulletins." },
    affective: { title: "Évaluations comportementales et psychomotrices", description: "Suivez le caractère et les compétences — ponctualité, leadership, soin, et plus — tout au long du trimestre." },
    homework: { title: "Suivi des devoirs", description: "Donnez des devoirs et suivez les rendus par élève, avec des taux de réalisation qui apparaissent sur les bulletins." },
    fees: { title: "Registre des frais de scolarité", description: "Un vrai compte de frais par élève et par trimestre — charges, paiements, reçus et soldes impayés, toujours exacts." },
    parent: { title: "Portail parents, sans mot de passe", description: "Les parents reçoivent un simple code d'accès — sans identifiant ni mot de passe — pour voir les résultats, les présences et les devoirs de chaque enfant au même endroit." },
    promotion: { title: "Moteur de passage de classe", description: "Définissez vos règles de passage une fois, visualisez les recommandations pour toute la classe, puis confirmez en un clic — avec tout l'historique académique conservé." },
    lock: { title: "Verrouillage des résultats", description: "Publiez les résultats pour les parents, puis verrouillez-les officiellement comme dossier de référence — aucune modification accidentelle par la suite." },
    roles: { title: "Rôles et permissions du personnel", description: "Créez des rôles personnalisés — Économe, Responsable des examens, Coordinateur pédagogique — et accordez exactement l'accès nécessaire à chacun." },
    announcements: { title: "Annonces", description: "Publiez des informations pour tout l'établissement, à destination du personnel ou des parents, avec expiration automatique — fini de courir après les gens sur WhatsApp." }
  },
  scale: {
    title: "Conçu pour les grandes institutions",
    sub: "L'infrastructure dont les établissements ont réellement besoin, pas seulement un tableur plus joli.",
    items: ["Architecture multi-établissements", "Permissions basées sur les rôles", "Isolation sécurisée des données institutionnelles", "Journaux d'audit", "Processus académiques configurables", "Image de marque de l'établissement", "Domaines institutionnels personnalisés", "Opérations en masse", "Processus et rappels automatisés", "Notifications", "Rapports institutionnels", "Authentification sécurisée par session"]
  },
  chaos: {
    title: "Du chaos des tableurs à un système académique connecté",
    without: "Sans Eduxellence", with: "Avec Eduxellence",
    withoutItems: ["Des tableurs éparpillés entre les départements", "Calculs et compilation des résultats à la main", "Dossiers étudiants déconnectés", "Goulots d'étranglement à chaque inscription semestrielle", "Nettoyage des données d'admission après chaque rentrée", "Validations manquantes ou informelles", "Peu de visibilité sur la situation de l'établissement", "Communication manuelle et dispersée"],
    withItems: ["Une structure académique, une source de vérité", "Résultats calculés et vérifiés automatiquement", "Chaque dossier étudiant connecté de bout en bout", "Inscription aux cours en libre-service avec échéances", "Import en masse des admissions avec détection des doublons", "Processus structuré de revue → validation", "Tableaux de bord en temps réel pour chaque rôle", "Notifications et annonces intégrées"]
  },
  ecosystem: { title: "Un écosystème de fonctionnalités complet" },
  security: {
    title: "Sécurité et gouvernance",
    sub: "Un logiciel institutionnel exige une protection des données de niveau institutionnel — pas une réflexion après coup.",
    isolation: { title: "Isolation des données par ligne", description: "Les données de chaque établissement sont isolées au niveau de la base de données — pas seulement filtrées dans l'application." },
    roles: { title: "Permissions basées sur les rôles", description: "Des rôles précis et attribuables — accordez exactement l'accès dont chaque membre du personnel a besoin." },
    audit: { title: "Journaux d'audit", description: "Les actions sensibles sont enregistrées avec qui, quoi et quand — pas seulement l'état final." },
    lock: { title: "Verrouillage des résultats", description: "Publiez, puis verrouillez officiellement les résultats comme dossier de référence — aucune modification discrète par la suite." },
    domains: { title: "Domaines institutionnels personnalisés", description: "Hébergez votre portail sur votre propre domaine, avec un certificat SSL vérifié." },
    auth: { title: "Authentification sécurisée", description: "Authentification par session avec autorisation vérifiée côté serveur à chaque requête." }
  },
  pricingSection: {
    title: "Des tarifs simples et transparents", sub: "Choisissez la formule adaptée à votre établissement.",
    popular: "Le plus populaire", startFree: "Commencer gratuitement", getStarted: "Commencer",
    heLabel: "Établissements supérieurs",
    heTitle: "Une tarification par étudiant et par trimestre qui évolue avec vous",
    heSub: "D'un projet pilote dans une seule faculté à une grande université, avec une offre négociée dédiée aux plus grands établissements.",
    heCta: "Voir les tarifs pour l'enseignement supérieur"
  },
  plans: {
    free: { name: "Gratuit", period: "pour toujours", description: "Pour les enseignants qui veulent essayer avant de s'engager.", features: ["1 classe", "Jusqu'à 30 élèves", "Calculs automatiques", "Bulletins PDF", "Export Excel"] },
    solo: { name: "Enseignant Pro", period: "par trimestre", description: "Pour les enseignants qui gèrent un nombre illimité de classes.", features: ["Classes illimitées", "Jusqu'à 150 élèves", "Bulletins PDF", "Appréciations IA", "Génération du tableau récapitulatif"] },
    small: { name: "Petite école", period: "par trimestre", description: "Pour les très petites écoles qui démarrent.", features: ["Jusqu'à 100 élèves", "Présences et évaluations comportementales/psychomotrices", "Portail parents avec codes d'accès", "Moteur de passage de classe", "Logo et image de marque de l'école"] },
    standard: { name: "École standard", period: "par trimestre", description: "Pour les écoles en croissance — notre meilleur rapport qualité-prix par élève.", features: ["Jusqu'à 300 élèves", "Tout ce qui est inclus dans Petite école", "Suivi des devoirs", "Journaux d'audit avancés", "Assistance prioritaire"] },
    premium: { name: "École premium", period: "par trimestre", description: "Pour les écoles établies. La capacité évolue avec votre croissance.", features: ["Jusqu'à 500 élèves (capacité extensible)", "Tout ce qui est inclus dans École standard", "Registre des frais avec reçus", "Rôles et permissions personnalisés du personnel", "Assistance dédiée"] }
  },
  finalCta: {
    title: "Prêt à moderniser votre établissement ?",
    sub: "Découvrez Eduxellence Results ou parlez-nous de votre établissement.",
    start: "Commencer gratuitement", explore: "Découvrir l'enseignement supérieur", talk: "Parler à Eduxellence"
  },
  contactSection: {
    badge: "CONTACT ET ASSISTANCE", title: "Besoin d'aide ou une question ?",
    sub: "Contactez notre équipe d'assistance pour de l'aide, des renseignements ou des commentaires.",
    phone: "Téléphone", email: "E-mail"
  }
};

const ES = {
  hero: {
    badge: "Gratis para empezar en escuelas — sin tarjeta de crédito",
    title1: "El sistema operativo académico",
    title2: "para instituciones educativas modernas",
    sub: "Gestione estudiantes, estructuras académicas, cursos, matrícula, resultados, asistencia, pagos, comunicación y flujos de trabajo institucionales desde una plataforma conectada — pensada tanto para escuelas como para instituciones de educación superior.",
    startFree: "Empezar gratis", exploreHE: "Explorar la educación superior"
  },
  audience: { schools: "Escuelas", universities: "Universidades", polytechnics: "Politécnicos", colleges: "Colegios de educación", providers: "Proveedores educativos" },
  platform: {
    title: "Una plataforma. Instituciones distintas.",
    sub: "El mismo núcleo conectado — estructura académica, registros, aprobaciones e informes — se adapta a cómo una escuela gestiona un trimestre y cómo una universidad gestiona un semestre.",
    heLabel: "Instituciones de educación superior",
    schoolItems: ["Admisiones y expedientes de estudiantes", "Clases y asignaturas", "Calificaciones, resultados y boletines", "Asistencia y tareas", "Libro de pagos", "Portal para padres", "Motor de promoción", "Roles y permisos del personal"],
    heItems: ["Facultades y departamentos", "Programas y catálogo de cursos", "Admisión de estudiantes e importación masiva", "Cohortes académicas y versiones del plan de estudios", "Matrícula de cursos y asignación de docentes", "Revisión departamental → aprobación del Senado", "Promedio acumulado y expedientes académicos", "Informes institucionales"]
  },
  connected: {
    title: "Operaciones académicas, conectadas",
    sub: "No un conjunto de herramientas desconectadas — un solo flujo de trabajo, de principio a fin.",
    steps: ["Admisión", "Incorporación", "Plan de estudios", "Matrícula", "Asistencia", "Evaluación", "Resultados", "Revisión", "Aprobación", "Expediente académico"]
  },
  he: {
    badge: "EDUCACIÓN SUPERIOR",
    title: "Un sistema operativo académico para universidades, politécnicos y colegios universitarios",
    sub: "Desde la estructura de facultades hasta la aprobación del Senado — todo el ciclo académico superior, conectado.",
    pricingCta: "Ver precios para educación superior"
  },
  tertiary: {
    faculty: { title: "Estructura de facultades y departamentos", description: "Modele la estructura académica real de su institución — facultades, departamentos y programas." },
    programmes: { title: "Programas y catálogo de cursos", description: "Mantenga todo su catálogo de cursos con versiones del plan de estudios a lo largo del tiempo." },
    admission: { title: "Admisión e importación masiva", description: "Importe cohortes completas con detección de duplicados, o admita estudiantes uno por uno." },
    cohorts: { title: "Cohortes y versiones del plan de estudios", description: "Siga a los estudiantes por ingreso y sepa qué versión del plan de estudios se aplica a cada uno." },
    registration: { title: "Matrícula de cursos", description: "Matrícula de autoservicio según los plazos, con grupos de optativas y asignación de docentes." },
    approval: { title: "Revisión departamental → aprobación del Senado", description: "Una verdadera cadena de aprobación en varias etapas — departamento, facultad, secretaría académica y Senado." },
    gpa: { title: "Promedio, promedio acumulado e historial académico", description: "Cálculo automático del promedio y del promedio acumulado, con un expediente académico completo por estudiante." },
    deadlines: { title: "Plazos de matrícula y recordatorios", description: "Plazos configurables con recordatorios automáticos para los estudiantes." },
    publication: { title: "Publicación de resultados y certificados de notas", description: "Publique los resultados a los estudiantes, con exportación a PDF para los documentos oficiales." }
  },
  schoolSection: {
    title: "Todo lo que una escuela necesita, en un solo lugar",
    sub: "Desde el registro continuo de calificaciones hasta las decisiones de promoción, y los padres consultando los resultados en su teléfono — un solo sistema conectado, no una docena de hojas de cálculo."
  },
  features: {
    autosave: { title: "Guardado automático mientras escribe", description: "Cada tecla se guarda automáticamente. Sin botón de guardar. Sin trabajo perdido. Nunca." },
    calc: { title: "Cálculos instantáneos", description: "Totales, promedios, porcentajes, notas y posiciones en la clase se calculan en el momento en que se registra una calificación." },
    broadsheet: { title: "Cuadro de resultados en un clic", description: "Genere el cuadro de resultados completo de la clase como archivo de Excel cuando lo necesite." },
    reports: { title: "Boletines profesionales", description: "Boletines en PDF con el logotipo de su escuela, el lema y la firma del director." },
    bulk: { title: "Carga masiva por CSV", description: "Matricule a toda su clase de una vez subiendo una hoja de cálculo. Los duplicados se detectan automáticamente." },
    ai: { title: "Observaciones generadas por IA", description: "Comentarios adaptados a cada estudiante — generados automáticamente y editables en cualquier momento." },
    attendance: { title: "Control de asistencia", description: "Registre la asistencia diaria en segundos. Los porcentajes se calculan solos y pasan directamente a los boletines." },
    affective: { title: "Valoración afectiva y psicomotriz", description: "Siga el desarrollo del carácter y las habilidades — puntualidad, liderazgo, orden y más — durante todo el trimestre." },
    homework: { title: "Control de tareas", description: "Asigne tareas y siga las entregas por estudiante, con porcentajes de cumplimiento que aparecen en los boletines." },
    fees: { title: "Libro de pagos", description: "Una cuenta real por estudiante y trimestre — cargos, pagos, recibos y saldos pendientes, siempre exactos." },
    parent: { title: "Portal para padres, sin contraseña", description: "Los padres reciben un sencillo código de acceso — sin usuario ni contraseña — para ver los resultados, la asistencia y las tareas de cada hijo en un solo lugar." },
    promotion: { title: "Motor de promoción", description: "Defina sus reglas de promoción una vez, vea las recomendaciones para toda la clase y confirme con un clic — conservando todo el historial académico." },
    lock: { title: "Bloqueo de resultados", description: "Publique los resultados para los padres y bloquéelos formalmente como registro oficial — sin ediciones accidentales después." },
    roles: { title: "Roles y permisos del personal", description: "Cree roles personalizados — Tesorero, Responsable de exámenes, Coordinador académico — y otorgue exactamente el acceso que cada persona necesita." },
    announcements: { title: "Anuncios", description: "Publique comunicados para todo el centro, dirigidos al personal o a los padres, con caducidad automática — se acabó perseguir a la gente por WhatsApp." }
  },
  scale: {
    title: "Diseñado para la escala institucional",
    sub: "La infraestructura que las instituciones realmente necesitan, no solo una hoja de cálculo más bonita.",
    items: ["Arquitectura multiinstitución", "Permisos basados en roles", "Aislamiento seguro de los datos institucionales", "Registros de auditoría", "Flujos académicos configurables", "Imagen de marca de la institución", "Dominios institucionales personalizados", "Operaciones masivas", "Flujos y recordatorios automatizados", "Notificaciones", "Informes institucionales", "Autenticación segura basada en sesión"]
  },
  chaos: {
    title: "Del caos de las hojas de cálculo a un sistema académico conectado",
    without: "Sin Eduxellence", with: "Con Eduxellence",
    withoutItems: ["Hojas de cálculo fragmentadas entre departamentos", "Cálculo y recopilación manual de resultados", "Expedientes de estudiantes desconectados", "Cuellos de botella en la matrícula cada semestre", "Depuración de datos de admisión después de cada ingreso", "Aprobaciones ausentes o informales", "Poca visibilidad del estado de la institución", "Comunicación manual y dispersa"],
    withItems: ["Una estructura académica, una única fuente de verdad", "Resultados calculados y revisados automáticamente", "Cada expediente conectado de principio a fin", "Matrícula de cursos de autoservicio con plazos", "Importación masiva de admisiones con detección de duplicados", "Flujo estructurado de revisión → aprobación", "Paneles en tiempo real para cada rol", "Notificaciones y anuncios integrados"]
  },
  ecosystem: { title: "Un ecosistema completo de funciones" },
  security: {
    title: "Seguridad y gobernanza",
    sub: "El software institucional necesita una protección de datos de nivel institucional — no un añadido de última hora.",
    isolation: { title: "Aislamiento de datos a nivel de fila", description: "Los datos de cada institución están aislados a nivel de base de datos — no solo filtrados en la aplicación." },
    roles: { title: "Permisos basados en roles", description: "Roles detallados y asignables — otorgue exactamente el acceso que necesita cada miembro del personal." },
    audit: { title: "Registros de auditoría", description: "Las acciones sensibles se registran con quién, qué y cuándo — no solo el estado final." },
    lock: { title: "Bloqueo de resultados", description: "Publique y luego bloquee formalmente los resultados como registro oficial — sin ediciones silenciosas después." },
    domains: { title: "Dominios institucionales personalizados", description: "Ejecute su portal en su propio dominio, con SSL verificado." },
    auth: { title: "Autenticación segura", description: "Autenticación basada en sesión con autorización verificada en el servidor en cada solicitud." }
  },
  pricingSection: {
    title: "Precios sencillos y transparentes", sub: "Elija el camino que mejor se adapte a su institución.",
    popular: "Más popular", startFree: "Empezar gratis", getStarted: "Comenzar",
    heLabel: "Instituciones de educación superior",
    heTitle: "Precios por estudiante y por trimestre que crecen con usted",
    heSub: "Desde un piloto en una sola facultad hasta una gran universidad, con un nivel negociado a medida para las instituciones más grandes.",
    heCta: "Ver precios para educación superior"
  },
  plans: {
    free: { name: "Gratis", period: "para siempre", description: "Para docentes que quieren probar antes de comprometerse.", features: ["1 clase", "Hasta 30 estudiantes", "Cálculos automáticos", "Boletines en PDF", "Exportación a Excel"] },
    solo: { name: "Docente Pro", period: "por trimestre", description: "Para docentes que gestionan cualquier número de clases.", features: ["Clases ilimitadas", "Hasta 150 estudiantes", "Boletines en PDF", "Observaciones con IA", "Generación del cuadro de resultados"] },
    small: { name: "Escuela pequeña", period: "por trimestre", description: "Para escuelas muy pequeñas que están empezando.", features: ["Hasta 100 estudiantes", "Asistencia y valoración afectiva/psicomotriz", "Portal para padres con códigos de acceso", "Motor de promoción", "Logotipo e imagen de marca de la escuela"] },
    standard: { name: "Escuela estándar", period: "por trimestre", description: "Para escuelas en crecimiento — nuestra mejor relación calidad-precio por estudiante.", features: ["Hasta 300 estudiantes", "Todo lo incluido en Escuela pequeña", "Control de tareas", "Registros de auditoría avanzados", "Soporte prioritario"] },
    premium: { name: "Escuela premium", period: "por trimestre", description: "Para escuelas consolidadas. La capacidad crece con usted.", features: ["Hasta 500 estudiantes (capacidad ampliable)", "Todo lo incluido en Escuela estándar", "Libro de pagos con recibos", "Roles y permisos personalizados del personal", "Soporte dedicado"] }
  },
  finalCta: {
    title: "¿Listo para modernizar su institución?",
    sub: "Explore Eduxellence Results o hable con nosotros sobre su institución.",
    start: "Empezar gratis", explore: "Explorar la educación superior", talk: "Hablar con Eduxellence"
  },
  contactSection: {
    badge: "CONTACTO Y SOPORTE", title: "¿Necesita ayuda o tiene una pregunta?",
    sub: "Póngase en contacto con nuestro equipo de soporte para recibir ayuda, hacer consultas o enviar comentarios.",
    phone: "Teléfono", email: "Correo electrónico"
  }
};

const NEW = { en: EN, fr: FR, es: ES };
for (const loc of ["en", "fr", "es"]) {
  const file = "messages/" + loc + ".json";
  const current = JSON.parse(fs.readFileSync(file, "utf8"));
  current.landing = merge(current.landing || {}, NEW[loc]);
  fs.writeFileSync(file, JSON.stringify(current, null, 2) + "\n", "utf8");
  console.log("updated", file);
}