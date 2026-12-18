// Adds the "website" messages and the settingsNav.website label to messages/en.json, es.json and fr.json.
import fs from 'node:fs'

const DATA = {
  "en": {
    "website": {
      "title": "Website",
      "subtitle": "Build your school website step by step. You can publish at any point and improve it later.",
      "published": "Published",
      "notPublished": "Not published",
      "unsavedSuffix": "unsaved changes",
      "saveDraft": "Save draft",
      "saving": "Saving…",
      "publish": "Publish",
      "publishing": "Publishing…",
      "unpublish": "Unpublish",
      "progress": "Setup progress",
      "stepsDone": "{done} of {total} steps done",
      "steps": {
        "identity": "School name and logo",
        "photos": "School photographs",
        "welcome": "Welcome message",
        "quote": "Quotation",
        "look": "Template and colours",
        "contact": "Contact details",
        "publish": "Preview and publish"
      },
      "identity": {
        "name": "School name",
        "motto": "Motto or slogan",
        "logo": "Logo",
        "upload": "Upload logo",
        "replace": "Replace logo",
        "logoAlt": "School logo"
      },
      "photos": {
        "intro": "Add at least three photographs of your school. The first picture is used as the main banner.",
        "add": "Add pictures",
        "uploading": "Uploading…",
        "limit": "Up to {max} pictures. Large photos are resized automatically to save data.",
        "caption": "Caption (optional)",
        "moveUp": "Move up",
        "moveDown": "Move down",
        "remove": "Remove",
        "headline": "Banner headline",
        "subheadline": "Banner sub-headline",
        "gallery": "Gallery pictures",
        "alt": "School photograph"
      },
      "welcome": {
        "title": "Welcome title",
        "titlePh": "Welcome to {name}",
        "school": "our school",
        "body": "Welcome text",
        "author": "Written by",
        "role": "Their role",
        "rolePh": "Proprietor, Principal…"
      },
      "quote": {
        "text": "Quotation",
        "author": "Said by",
        "role": "Their role"
      },
      "look": {
        "template": "Template: Modern. More templates are coming, and your content will carry over when you switch.",
        "palette": {
          "royalBlue": "Royal blue",
          "forestGreen": "Forest green",
          "maroon": "Maroon",
          "purple": "Purple",
          "orange": "Orange",
          "teal": "Teal"
        }
      },
      "contact": {
        "address": "Address",
        "phone": "Phone",
        "email": "Email",
        "link": "{network} link (https://…)"
      },
      "publishStep": {
        "live": "Your website is live.",
        "notLive": "Your website is not live yet. Use Publish at the top when you are ready.",
        "visit": "Visit it at",
        "addDomain": "Add and verify your school address in <a>Custom Domains</a> to give visitors a web address.",
        "whiteLabel": "Removing the “Powered by Eduxellence” line is part of <a>White-label</a>.",
        "versions": "Earlier published versions",
        "version": "Version {n} · {date}",
        "restore": "Restore to draft"
      },
      "preview": {
        "title": "Preview of your saved draft",
        "computer": "Computer",
        "phone": "Phone",
        "unsaved": "You have unsaved changes. Save the draft to update the preview.",
        "frame": "Website preview"
      },
      "msg": {
        "saved": "Draft saved.",
        "published": "Your website is published.",
        "offline": "Your website is offline. Your content is kept.",
        "imageType": "Please choose a JPG, PNG or WebP picture.",
        "imageBig": "That picture is larger than 15 MB. Please choose a smaller one.",
        "stillBig": "This picture is still too large. Please try a smaller one.",
        "uploadFailed": "Upload failed. Please try again.",
        "processFail": "Could not process this picture.",
        "confirmUnpublish": "Take your website offline? Visitors will see your login page instead. Nothing is deleted.",
        "confirmRestore": "Load published version {n} into your draft? Your current draft will be replaced."
      },
      "noAccess": {
        "title": "Website",
        "text": "Only your school administrator can manage the website."
      }
    },
    "nav": "Website"
  },
  "es": {
    "website": {
      "title": "Sitio web",
      "subtitle": "Cree el sitio web de su escuela paso a paso. Puede publicarlo en cualquier momento y mejorarlo después.",
      "published": "Publicado",
      "notPublished": "No publicado",
      "unsavedSuffix": "cambios sin guardar",
      "saveDraft": "Guardar borrador",
      "saving": "Guardando…",
      "publish": "Publicar",
      "publishing": "Publicando…",
      "unpublish": "Anular publicación",
      "progress": "Progreso de la configuración",
      "stepsDone": "{done} de {total} pasos completados",
      "steps": {
        "identity": "Nombre y logotipo de la escuela",
        "photos": "Fotografías de la escuela",
        "welcome": "Mensaje de bienvenida",
        "quote": "Cita",
        "look": "Plantilla y colores",
        "contact": "Datos de contacto",
        "publish": "Vista previa y publicación"
      },
      "identity": {
        "name": "Nombre de la escuela",
        "motto": "Lema o eslogan",
        "logo": "Logotipo",
        "upload": "Subir logotipo",
        "replace": "Reemplazar logotipo",
        "logoAlt": "Logotipo de la escuela"
      },
      "photos": {
        "intro": "Agregue al menos tres fotografías de su escuela. La primera imagen se usa como banner principal.",
        "add": "Agregar imágenes",
        "uploading": "Subiendo…",
        "limit": "Hasta {max} imágenes. Las fotos grandes se redimensionan automáticamente para ahorrar datos.",
        "caption": "Pie de foto (opcional)",
        "moveUp": "Subir",
        "moveDown": "Bajar",
        "remove": "Quitar",
        "headline": "Título del banner",
        "subheadline": "Subtítulo del banner",
        "gallery": "Imágenes de la galería",
        "alt": "Fotografía de la escuela"
      },
      "welcome": {
        "title": "Título de bienvenida",
        "titlePh": "Bienvenidos a {name}",
        "school": "nuestra escuela",
        "body": "Texto de bienvenida",
        "author": "Escrito por",
        "role": "Su cargo",
        "rolePh": "Propietario, Director…"
      },
      "quote": {
        "text": "Cita",
        "author": "Dicho por",
        "role": "Su cargo"
      },
      "look": {
        "template": "Plantilla: Moderna. Pronto habrá más plantillas y su contenido se conservará al cambiar.",
        "palette": {
          "royalBlue": "Azul real",
          "forestGreen": "Verde bosque",
          "maroon": "Granate",
          "purple": "Morado",
          "orange": "Naranja",
          "teal": "Verde azulado"
        }
      },
      "contact": {
        "address": "Dirección",
        "phone": "Teléfono",
        "email": "Correo electrónico",
        "link": "Enlace de {network} (https://…)"
      },
      "publishStep": {
        "live": "Su sitio web está en línea.",
        "notLive": "Su sitio web aún no está en línea. Use Publicar, arriba, cuando esté listo.",
        "visit": "Visítelo en",
        "addDomain": "Agregue y verifique la dirección de su escuela en <a>Dominios personalizados</a> para dar a los visitantes una dirección web.",
        "whiteLabel": "Quitar la línea «Con tecnología de Eduxellence» forma parte de <a>Marca blanca</a>.",
        "versions": "Versiones publicadas anteriores",
        "version": "Versión {n} · {date}",
        "restore": "Restaurar al borrador"
      },
      "preview": {
        "title": "Vista previa de su borrador guardado",
        "computer": "Computadora",
        "phone": "Teléfono",
        "unsaved": "Tiene cambios sin guardar. Guarde el borrador para actualizar la vista previa.",
        "frame": "Vista previa del sitio web"
      },
      "msg": {
        "saved": "Borrador guardado.",
        "published": "Su sitio web está publicado.",
        "offline": "Su sitio web está fuera de línea. Su contenido se conserva.",
        "imageType": "Elija una imagen JPG, PNG o WebP.",
        "imageBig": "Esa imagen supera los 15 MB. Elija una más pequeña.",
        "stillBig": "Esta imagen sigue siendo demasiado grande. Pruebe con una más pequeña.",
        "uploadFailed": "Error al subir. Inténtelo de nuevo.",
        "processFail": "No se pudo procesar esta imagen.",
        "confirmUnpublish": "¿Desconectar su sitio web? Los visitantes verán su página de inicio de sesión. No se elimina nada.",
        "confirmRestore": "¿Cargar la versión publicada {n} en su borrador? Su borrador actual será reemplazado."
      },
      "noAccess": {
        "title": "Sitio web",
        "text": "Solo el administrador de su escuela puede gestionar el sitio web."
      }
    },
    "nav": "Sitio web"
  },
  "fr": {
    "website": {
      "title": "Site web",
      "subtitle": "Créez le site web de votre école étape par étape. Vous pouvez le publier à tout moment et l'améliorer ensuite.",
      "published": "Publié",
      "notPublished": "Non publié",
      "unsavedSuffix": "modifications non enregistrées",
      "saveDraft": "Enregistrer le brouillon",
      "saving": "Enregistrement…",
      "publish": "Publier",
      "publishing": "Publication…",
      "unpublish": "Dépublier",
      "progress": "Progression de la configuration",
      "stepsDone": "{done} étapes sur {total} terminées",
      "steps": {
        "identity": "Nom et logo de l'école",
        "photos": "Photographies de l'école",
        "welcome": "Message de bienvenue",
        "quote": "Citation",
        "look": "Modèle et couleurs",
        "contact": "Coordonnées",
        "publish": "Aperçu et publication"
      },
      "identity": {
        "name": "Nom de l'école",
        "motto": "Devise ou slogan",
        "logo": "Logo",
        "upload": "Téléverser le logo",
        "replace": "Remplacer le logo",
        "logoAlt": "Logo de l'école"
      },
      "photos": {
        "intro": "Ajoutez au moins trois photographies de votre école. La première image sert de bannière principale.",
        "add": "Ajouter des images",
        "uploading": "Téléversement…",
        "limit": "Jusqu'à {max} images. Les grandes photos sont redimensionnées automatiquement pour économiser des données.",
        "caption": "Légende (facultatif)",
        "moveUp": "Monter",
        "moveDown": "Descendre",
        "remove": "Retirer",
        "headline": "Titre de la bannière",
        "subheadline": "Sous-titre de la bannière",
        "gallery": "Images de la galerie",
        "alt": "Photographie de l'école"
      },
      "welcome": {
        "title": "Titre de bienvenue",
        "titlePh": "Bienvenue à {name}",
        "school": "notre école",
        "body": "Texte de bienvenue",
        "author": "Rédigé par",
        "role": "Sa fonction",
        "rolePh": "Propriétaire, Directeur…"
      },
      "quote": {
        "text": "Citation",
        "author": "Dite par",
        "role": "Sa fonction"
      },
      "look": {
        "template": "Modèle : Moderne. D'autres modèles arrivent et votre contenu sera conservé si vous changez.",
        "palette": {
          "royalBlue": "Bleu roi",
          "forestGreen": "Vert forêt",
          "maroon": "Bordeaux",
          "purple": "Violet",
          "orange": "Orange",
          "teal": "Sarcelle"
        }
      },
      "contact": {
        "address": "Adresse",
        "phone": "Téléphone",
        "email": "E-mail",
        "link": "Lien {network} (https://…)"
      },
      "publishStep": {
        "live": "Votre site web est en ligne.",
        "notLive": "Votre site web n'est pas encore en ligne. Utilisez Publier, en haut, quand vous êtes prêt.",
        "visit": "Visitez-le à l'adresse",
        "addDomain": "Ajoutez et vérifiez l'adresse de votre école dans <a>Domaines personnalisés</a> pour donner une adresse web aux visiteurs.",
        "whiteLabel": "Retirer la mention « Propulsé par Eduxellence » fait partie de la <a>marque blanche</a>.",
        "versions": "Versions publiées précédentes",
        "version": "Version {n} · {date}",
        "restore": "Restaurer dans le brouillon"
      },
      "preview": {
        "title": "Aperçu de votre brouillon enregistré",
        "computer": "Ordinateur",
        "phone": "Téléphone",
        "unsaved": "Vous avez des modifications non enregistrées. Enregistrez le brouillon pour actualiser l'aperçu.",
        "frame": "Aperçu du site web"
      },
      "msg": {
        "saved": "Brouillon enregistré.",
        "published": "Votre site web est publié.",
        "offline": "Votre site web est hors ligne. Votre contenu est conservé.",
        "imageType": "Veuillez choisir une image JPG, PNG ou WebP.",
        "imageBig": "Cette image dépasse 15 Mo. Veuillez en choisir une plus petite.",
        "stillBig": "Cette image est encore trop grande. Essayez-en une plus petite.",
        "uploadFailed": "Échec du téléversement. Veuillez réessayer.",
        "processFail": "Impossible de traiter cette image.",
        "confirmUnpublish": "Mettre votre site web hors ligne ? Les visiteurs verront votre page de connexion. Rien n'est supprimé.",
        "confirmRestore": "Charger la version publiée {n} dans votre brouillon ? Votre brouillon actuel sera remplacé."
      },
      "noAccess": {
        "title": "Site web",
        "text": "Seul l'administrateur de votre école peut gérer le site web."
      }
    },
    "nav": "Site web"
  }
}

for (const loc of ['en', 'es', 'fr']) {
  const p = `messages/${loc}.json`
  const raw = fs.readFileSync(p, 'utf8')
  const hasBom = raw.charCodeAt(0) === 0xfeff
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const json = JSON.parse(hasBom ? raw.slice(1) : raw)
  json.website = DATA[loc].website
  json.settingsNav = { ...(json.settingsNav ?? {}), website: DATA[loc].nav }
  let out = JSON.stringify(json, null, 2)
  if (eol === '\r\n') out = out.replace(/\n/g, '\r\n')
  fs.writeFileSync(p, (hasBom ? '\ufeff' : '') + out + eol, 'utf8')
  console.log(`${loc}: website messages added`)
}
