# MONTPELLIER GUARD

Bot Discord pour le serveur Montpellier. Modération, anti-raid, niveaux, économie, casino, courses de chevaux, immobilier et un bar.

Préfixe : `+`. Toute commande qui vise quelqu'un marche aussi en répondant à son message.

<p>
  <img src="docs/slots.png" width="32%">
  <img src="docs/roulette.png" width="32%">
  <img src="docs/scratch.png" width="32%">
</p>
<p>
  <img src="docs/villa.png" width="32%">
  <img src="docs/rooftop.png" width="32%">
  <img src="docs/tower.png" width="32%">
</p>
<p>
  <img src="docs/race.gif" width="48%">
  <img src="docs/horse.png" width="48%">
</p>
<p><img src="docs/banks.png" width="100%"></p>
<p>
  <img src="docs/wallet.png" width="24%">
  <img src="docs/profile.png" width="36%">
  <img src="docs/rank.png" width="36%">
</p>

## Lancer le bot

Il faut Node 22.13 ou plus.

```
npm install
cp .env.example .env
npm start
```

Mets le token du bot dans `.env`. Sur le portail développeur Discord, active **Server Members Intent** et **Message Content Intent**.

Les données sont dans `data/montpellier.db`, créé tout seul au premier lancement.

Pour commencer sur un serveur : `+setup`, puis `+help`.

## Dédé, l'IA du serveur

Ping le bot ou réponds à un de ses messages et Dédé te répond. Il faut une clé [OpenRouter](https://openrouter.ai) dans `OPENROUTER_KEY` (`.env`). Les modèles gratuits marchent. Sans clé, Dédé reste muet.

## Commandes

### Modération

| Commande | Ce que ça fait |
|---|---|
| `+ban <membre\|réponse> [durée] [raison]` | Bannir un membre. Réponds à un message pour viser son auteur. Ajoute une durée pour un ban temporaire. |
| `+tempban <membre\|réponse> <durée> [raison]` | Bannir un membre pour une durée donnée. |
| `+hackban <id> [raison]` | Bannir quelqu'un par ID, même s'il n'est pas sur le serveur. |
| `+massban <id> <id> ... [\| raison]` | Bannir jusqu'à 200 utilisateurs par ID d'un coup. |
| `+softban <membre\|réponse> [raison]` | Ban puis déban pour effacer ses messages des 7 derniers jours. |
| `+unban <id> [raison]` | Débannir quelqu'un par ID. |
| `+unbanall` | Débannir tout le monde. |
| `+banlist` | Liste des bannis. |
| `+kick <membre\|réponse> [raison]` | Expulser un membre. |
| `+mute <membre\|réponse> [durée] [raison]` | Rendre muet un membre (timeout). 10 minutes par défaut, 28 jours max. |
| `+unmute <membre\|réponse> [raison]` | Retirer un timeout. |
| `+muted` | Liste des membres en timeout. |
| `+warn <membre\|réponse> <raison>` | Avertir un membre. Les paliers d'avertissements déclenchent des sanctions automatiques. |
| `+warnpunish <nombre> <timeout\|kick\|ban\|off> [durée]` | Définir une sanction automatique quand un membre atteint un certain nombre d'avertissements. |
| `+warnings [membre\|réponse]` | Voir les avertissements actifs d'un membre. |
| `+delwarn <numéro de sanction>` | Retirer un avertissement via son numéro. |
| `+clearwarns <membre\|réponse>` | Retirer tous les avertissements d'un membre. |
| `+case <numéro>` | Voir une sanction. |
| `+modlogs [membre\|réponse]` | Voir tout l'historique de modération d'un membre. |
| `+reason <sanction> <nouvelle raison>` | Modifier la raison d'une sanction. |
| `+modstats [modérateur]` | Actions effectuées par un modérateur. |
| `+note <membre\|réponse> <texte>` | Ajouter une note staff privée sur un membre. |
| `+notes <membre\|réponse>` | Voir les notes staff d'un membre. |
| `+purge <nombre> [membre\|bots\|humans\|links\|images\|embeds\|contains <texte>]` | Supprimer des messages en masse avec filtres optionnels. Réponds à un message pour purger cette personne. |
| `+botclear [nombre]` | Supprimer les messages des bots et les appels de commandes. |
| `+nuke` | Cloner le salon et supprimer l'ancien pour effacer tous les messages. |
| `+lock [#salon] [raison]` | Empêcher @everyone d'écrire. |
| `+unlock [#salon]` | Permettre de nouveau à @everyone d'écrire. |
| `+lockdown [raison]` | Verrouiller tous les salons textuels du serveur. |
| `+unlockdown` | Déverrouiller tous les salons verrouillés par le lockdown. |
| `+hide [#salon]` | Cacher un salon à @everyone. |
| `+unhide [#salon]` | Rendre visible un salon caché. |
| `+slowmode <durée\|off> [#salon]` | Régler le mode lent du salon (6h max). |
| `+nick <membre\|réponse> <pseudo\|reset>` | Changer ou réinitialiser le pseudo d'un membre. |
| `+dehoist` | Retirer les symboles en début de pseudo utilisés pour passer en haut de la liste. |
| `+role <membre\|réponse> <rôle>` | Ajouter ou retirer un rôle à un membre. |
| `+roleall <rôle> [humans\|bots]` | Donner un rôle à tous les membres. |
| `+removeroleall <rôle>` | Retirer un rôle à tous les membres. |
| `+temprole <membre\|réponse> <durée> <rôle>` | Donner un rôle retiré automatiquement après une durée. |
| `+jail <membre\|réponse> [durée] [raison]` | Retirer les rôles d'un membre et l'enfermer avec un rôle prison. |
| `+unjail <membre\|réponse>` | Libérer un membre de prison et lui rendre ses rôles. |
| `+vckick <membre\|réponse>` | Déconnecter un membre du vocal. |
| `+vcmute <membre\|réponse>` | Activer/désactiver le mute serveur en vocal. |
| `+vcdeafen <membre\|réponse>` | Activer/désactiver la sourdine serveur en vocal. |
| `+move <membre\|réponse> <salon vocal>` | Déplacer un membre dans un autre salon vocal. |
| `+moveall <salon vocal>` | Déplacer tout le monde de ton salon vocal vers un autre. |
| `+setmodrole <rôle>` | Ajouter/retirer un rôle modérateur (accès à ban, kick, mute, warn, purge). |
| `+setadminrole <rôle>` | Ajouter/retirer un rôle admin du bot (accès complet aux commandes). |
| `+stripstaff <membre\|réponse>` | Retirer à un membre tous les rôles avec des permissions dangereuses. |
| `+massnick <pseudo\|reset>` | Changer ou réinitialiser le pseudo de tout le monde. |
| `+topic <texte>` | Changer la description du salon. |
| `+renamechannel <nom>` | Renommer le salon. |
| `+nsfw` | Activer/désactiver le NSFW sur le salon. |
| `+pin (réponse)` | Épingler le message auquel tu réponds. |
| `+unpin (réponse)` | Désépingler le message auquel tu réponds. |
| `+delete (réponse)` | Supprimer le message auquel tu réponds. |

### Protection

| Commande | Ce que ça fait |
|---|---|
| `+automod` | Panneau de contrôle de l'automod. |
| `+antinuke` | Panneau anti-nuke et anti-raid. |
| `+logs` | Panneau des logs. |
| `+setlog <mod\|message\|member\|voice\|server\|automod\|all> <#salon\|off>` | Définir un salon de logs. |
| `+badword <add\|remove\|list\|clear> [mots...]` | Gérer les mots interdits. |
| `+allowlink <domaine\|list>` | Autoriser/retirer un domaine pour le filtre de liens. |
| `+automodignore <#salon\|@rôle>` | Faire ignorer (ou plus) un salon ou un rôle par l'automod. |
| `+automodset <spamlimit\|spamwindow\|mentions\|caps\|emojis\|lines\|strikes\|duration> <valeur>` | Régler les seuils de l'automod. |
| `+whitelist <membre\|réponse\|list>` | Ajouter/retirer un membre de la whitelist anti-nuke. |
| `+antinukelimit <actions> <secondes>` | Seuil de déclenchement de l'anti-nuke. |
| `+antiraid <on\|off\|joins <n> <sec>\|age <jours> [kick\|ban]>` | Configurer l'anti-raid. |
| `+raidmode <on\|off>` | Expulser chaque nouveau membre tant qu'il est actif. |
| `+minage <jours\|0>` | Expulser les comptes de moins de X jours. |
| `+verification <rôle\|off>` | Définir le rôle donné après la vérification captcha. |
| `+verifypanel` | Poster le bouton de vérification. |
| `+security-audit` | Scanner les rôles et bots avec des permissions dangereuses. |

### Config

| Commande | Ce que ça fait |
|---|---|
| `+settings` | Vue d'ensemble de tous les réglages. |
| `+setup` | Panneau de config : installation du serveur en un clic et accès rapide à tous les panneaux. |
| `+prefix <nouveau préfixe>` | Changer le préfixe. |
| `+disable <commande\|catégorie>` | Désactiver une commande ou toute une catégorie. |
| `+enable <commande\|catégorie>` | Réactiver une commande ou une catégorie. |
| `+resetconfig` | Remettre tous les réglages par défaut (les données sont gardées). |

### Économie

| Commande | Ce que ça fait |
|---|---|
| `+wipe <membre\|réponse\|tout>` | Remet à zéro toute la progression du jeu (argent, propriétés, chevaux, objets, boosts, temps de recharge) d'un membre ou de tout le monde. Les niveaux et les stats sont gardés. |
| `+balance [membre\|réponse]` | Carte de ton solde. |
| `+cashapp [membre\|réponse]` | Écran d'accueil Cash App : solde, niveau, messages, vocal, rang. Réservé aux clients Cash App. |
| `+revolut [membre\|réponse]` | Écran d'accueil Revolut : solde, niveau, messages, vocal, rang. Réservé aux clients Revolut. |
| `+creditagricole [membre\|réponse]` | Écran d'accueil Crédit Agricole : solde, niveau, messages, vocal, rang. Réservé aux clients Crédit Agricole. |
| `+caissedepargne [membre\|réponse]` | Écran d'accueil Caisse d'Épargne : solde, niveau, messages, vocal, rang. Réservé aux clients Caisse d'Épargne. |
| `+hellobank [membre\|réponse]` | Écran d'accueil Hello bank : solde, niveau, messages, vocal, rang. Réservé aux clients Hello bank. |
| `+daily` | Récupère ta récompense quotidienne. Plus ta série est longue, plus tu gagnes. |
| `+weekly` | Récupère ta récompense hebdomadaire. |
| `+monthly` | Récupère ta récompense mensuelle. |
| `+work` | Bosse pour gagner de l'argent (toutes les 1 h). |
| `+crime` | De l'argent risqué (toutes les 2 h). |
| `+slut` | Fais du business dans la rue (toutes les 1 h). |
| `+beg` | Fais la manche (toutes les 5 min). |
| `+search` | Fouille un endroit pour trouver de l'argent (toutes les 10 min). |
| `+fish` | Va pêcher pour te faire de l'argent. |
| `+hunt` | Va chasser pour te faire de l'argent. |
| `+mine` | Va miner pour te faire de l'argent. |
| `+chop` | Va couper du bois pour te faire de l'argent. |
| `+dig` | Va creuser pour te faire de l'argent. |
| `+rob <membre\|réponse>` | Vole le cash de quelqu'un (toutes les 4 h). |
| `+createaccount [banque]` | Ouvre un compte : Revolut, Cash App, Crédit Agricole, Caisse d'Épargne ou Hello bank. Obligatoire pour déposer ou retirer. |
| `+bankapp [membre\|réponse]` | Ouvre ton appli bancaire. |
| `+switchbank [banque]` | Change de banque, ton argent suit. |
| `+closeaccount` | Ferme ton compte, le solde repasse en cash. |
| `+deposit <montant\|tout>` | Mets ton cash à la banque. |
| `+withdraw <montant\|tout>` | Retire de l'argent de la banque. |
| `+pay <membre\|réponse> <montant>` | Envoie du cash à quelqu'un. |
| `+richest [page]` | Classement des plus riches. |
| `+addmoney <membre\|réponse> <montant> [banque]` | Ajoute de l'argent à un membre. |
| `+giveall <montant> [banque] [@rôle]` | Donne de l'argent à tous les membres du serveur (ou d'un rôle). Les bots sont ignorés. |
| `+removemoney <membre\|réponse> <montant> [banque]` | Retire de l'argent à un membre. |
| `+resetmoney <membre\|réponse\|tout>` | Remet à zéro le cash et la banque d'un membre, ou de tout le monde (demande confirmation). |
| `+currency <symbole>` | Change le symbole de la monnaie. |
| `+setpayout <work\|crime> <min> <max>` | Règle les gains de work/crime. |
| `+shop` | Boutique du serveur. |
| `+additem <prix> <nom> \| [description] \| [@rôle] \| [stock]` | Ajoute un article à la boutique. |
| `+removeitem <numéro>` | Retire un article de la boutique. |
| `+buy <numéro\|nom> [quantité]` | Achète un article de la boutique. |
| `+inventory [membre\|réponse]` | Tes objets. |
| `+giveitem <membre\|réponse> <nom de l'objet>` | Donne un objet à quelqu'un. |
| `+roleincome <rôle> <montant par jour\|0>` | Revenu quotidien pour un rôle, à récupérer avec collect. |
| `+collect` | Récupère le revenu de tes rôles (une fois par jour). |
| `+interest` | Récupère 2 % d'intérêts sur ta banque (une fois par jour, max 5 000). |
| `+cooldowns` | Tes temps de recharge. |
| `+rep <membre\|réponse>` | Donne un point de réputation (une fois par jour). |
| `+setbio <texte>` | Change la bio de ton profil. |
| `+profile [membre\|réponse]` | Carte de profil. |
| `+marry <membre\|réponse>` | Demande quelqu'un en mariage. |
| `+divorce` | Mets fin à ton mariage. |
| `+pochon [variété]` | Achète un pochon au dealer. Très cher, booste tes revenus de travail pendant un moment. |

### Immobilier

| Commande | Ce que ça fait |
|---|---|
| `+realestate [catégorie]` | Agence immobilière : tous les biens à vendre. |
| `+buyproperty <type> [nom]` | Acheter un bien. Payé en cash, puis avec la banque. |
| `+properties [membre\|réponse]` | Les biens d'un membre. |
| `+property <numéro>` | Voir un bien. |
| `+collectprops` | Encaisser les revenus passifs de tous tes biens. |
| `+customize <numéro> [élément] [style]` | Personnaliser un bien : couleurs, toit, fenêtres, piscine, jardin, voitures, éclairage... |
| `+renameprop <numéro> <nom>` | Renommer un bien (affiché sur les enseignes). |
| `+sellproperty <numéro>` | Vendre un bien à 70 % de sa valeur. |
| `+lease <numéro> <loyer par jour\|off>` | Mettre un logement en location pour les autres joueurs. |
| `+rentals` | Les logements que tu peux louer à d'autres joueurs. |
| `+rent <numéro> [jours 1-30]` | Louer le logement d'un autre joueur. Les habitants gagnent plus au travail. |
| `+movein <numéro>` | Habiter un de tes logements pour profiter de son bonus de travail. |
| `+moveout` | Quitter ton logement actuel (sans remboursement). |
| `+evict <numéro>` | Mettre fin au bail d'un locataire. Les jours non utilisés sont remboursés. |
| `+myhome [membre\|réponse]` | Voir où habite quelqu'un. |
| `+visit <numéro\|membre\|réponse>` | Visiter un bien et laisser un j'aime. |
| `+estatetop` | Les plus gros empires immobiliers. |

### Casino & chevaux

| Commande | Ce que ça fait |
|---|---|
| `+horseshop` | Les chevaux à vendre. |
| `+buyhorse <race> [nom]` | Achète ton propre cheval de course. |
| `+horse [membre\|réponse]` | Affiche la carte d'un cheval. |
| `+renamehorse <nom>` | Renomme ton cheval. |
| `+trainhorse` | Entraîne ton cheval toutes les 2 heures pour monter sa vitesse ou son endurance. |
| `+sellhorse` | Vends ton cheval à moitié prix. |
| `+race <mise> <1-5\|moi>` | Parie sur un couloir ou fais courir ton cheval contre la maison. La victoire paie x4. |
| `+derby <entrée>` | Lance une course entre joueurs avec leurs chevaux. Le gagnant rafle le pot ; si un cheval de la maison gagne, tout le monde perd. |
| `+heineken <mise>` | Parie sur une Heineken. Capsule dorée x5, bien fraîche x2, bouteille tombée = rien. |
| `+beerpong <mise>` | Beer pong contre le barman. Plus t'es bourré, plus tu rates. |
| `+slots <mise>` | Machine à sous. Trois pareils, ça paie gros. |
| `+coinflip <mise> <pile\|face>` | Quitte ou double. |
| `+dice <mise> [1-6]` | Devine le chiffre (x5) ou bats le lancer du bot (x2). |
| `+roulette <mise> <rouge\|noir\|vert\|pair\|impair\|manque\|passe\|0-36>` | Roulette européenne. |
| `+blackjack <mise>` | Blackjack : carte, rester ou doubler. |
| `+crash <mise>` | Encaisse avant que le multiplicateur crashe. |
| `+mines <mise> [mines 1-15]` | Retourne les cases sûres, évite les mines, encaisse quand tu veux. |
| `+highlow <mise>` | Devine si la carte suivante est plus haute ou plus basse. Enchaîne les victoires. |
| `+tower <mise>` | Grimpe 8 étages. Chaque étage cache un piège sur trois portes. |
| `+wheel <mise>` | Fais tourner la roue des multiplicateurs. |
| `+prono <mise> @joueur` | Parie sur la prochaine partie de casino d'un joueur : x2 s'il gagne, perdu s'il perd. |
| `+prime @joueur <montant>` | Met une prime sur la tête d'un joueur, avec son avis de recherche. Sans montant, montre l'affiche. |
| `+kill @joueur` | Traque un joueur qui a une prime : gagne le duel de réflexe et la prime est à toi. |
| `+scratch <mise>` | Ticket à gratter : aligne trois symboles pareils. |
| `+rpsbet <mise> <pierre\|feuille\|ciseaux>` | Pierre-feuille-ciseaux, mais avec des thunes. |
| `+limbo <mise> <multiplicateur cible>` | Choisis un multiplicateur cible. Tu gagnes si le tirage l'atteint. |
| `+duel <membre\|réponse> <mise>` | Défie quelqu'un : le gagnant rafle les deux mises. |
| `+cleaderboard [profit\|mises\|gros\|parties\|victoires]` | Meilleurs joueurs du casino : bénéfice, mises, plus gros gain, parties, victoires. |
| `+cstats [membre\|réponse]` | Stats casino d'un joueur. |
| `+maxbet <montant\|0>` | Règle la mise max au casino (0 = illimitée). |

### Niveaux

| Commande | Ce que ça fait |
|---|---|
| `+su [membre\|réponse]` | Carte de stats : messages, heures en vocal, niveau, classements et activité sur 14 jours. |
| `+rank [membre\|réponse]` | Ta carte de niveau. |
| `+levels [page]` | Classement des niveaux. |
| `+topmessages [page]` | Classement des messages (depuis toujours). |
| `+topvoice [page]` | Classement du vocal (depuis toujours). |
| `+topweek` | Les plus actifs de la semaine (messages). |
| `+topvoiceweek` | Les plus actifs en vocal cette semaine. |
| `+topday` | Les plus actifs aujourd'hui. |
| `+topmonth` | Les plus actifs des 30 derniers jours. |
| `+messages [membre\|réponse]` | Nombre de messages. |
| `+voicetime [membre\|réponse]` | Temps en vocal. |
| `+serverstats` | Carte d'activité du serveur. |
| `+setxp <membre\|réponse> <xp>` | Définit l'XP d'un membre. |
| `+setlevel <membre\|réponse> <niveau>` | Définit le niveau d'un membre. |
| `+addxp <membre\|réponse> <xp>` | Donne de l'XP. |
| `+removexp <membre\|réponse> <xp>` | Retire de l'XP. |
| `+resetxp <membre\|réponse\|tout>` | Remet à zéro l'XP d'un membre ou de tout le monde. |
| `+resetstats <messages\|voice> [tout]` | Remet à zéro les compteurs de messages ou de vocal pour tout le monde. |
| `+levelrole <niveau> <rôle\|remove>` | Donne un rôle quand un niveau est atteint. |
| `+levelrewards` | Liste des récompenses de niveau. |
| `+stackroles` | Active/désactive le cumul des anciens rôles de niveau. |
| `+levelchannel <#salon\|current\|dm\|off>` | Où envoyer les messages de passage de niveau. |
| `+levelmessage <texte avec {user} {level}>` | Message de passage de niveau personnalisé. |
| `+xprate <min> <max>` | Fourchette d'XP par message. |
| `+xpcooldown <secondes>` | Délai entre deux gains d'XP. |
| `+voicexp <xp par minute\|0>` | XP par minute en vocal. |
| `+noxp <#salon\|@rôle>` | Active/désactive un salon ou un rôle qui ne gagne pas d'XP. |
| `+xpmultiplier <rôle> <multiplicateur\|0>` | Multiplicateur d'XP pour un rôle (ex. boosters x2). |
| `+levelsystem` | Active ou désactive le système de niveaux. |

### Communauté

| Commande | Ce que ça fait |
|---|---|
| `+giveaway <durée> <gagnants> <lot> [\| @rôle requis]` | Lancer un giveaway. |
| `+gend <id du message>` | Terminer un giveaway maintenant. |
| `+greroll <id du message>` | Tirer un nouveau gagnant. |
| `+glist` | Giveaways en cours. |
| `+poll <question> \| <option> \| <option> ...` | Sondage à boutons avec résultats en direct (5 options max). Sans options : oui/non. |
| `+suggest <idée>` | Proposer une suggestion. |
| `+approve <numéro> [raison]` | Marquer une suggestion comme acceptée. |
| `+deny <numéro> [raison]` | Marquer une suggestion comme refusée. |
| `+consider <numéro> [raison]` | Marquer une suggestion comme à l'étude. |
| `+implemented <numéro> [raison]` | Marquer une suggestion comme mise en place. |
| `+suggestchannel <#salon\|off>` | Les messages de ce salon deviennent des suggestions. |
| `+ticketpanel [titre] \| [description] \| [sujet, sujet...]` | Poster un panneau de tickets. |
| `+ticketsetup <id\|nom de catégorie> [@rôles staff...]` | Catégorie des tickets et rôles du staff. |
| `+ticketlog <#salon\|off>` | Salon pour les transcripts des tickets. |
| `+tadd <membre\|réponse>` | Ajouter quelqu'un à ce ticket. |
| `+tremove <membre\|réponse>` | Retirer quelqu'un de ce ticket. |
| `+close` | Fermer ce ticket. |
| `+rolepanel <titre> \| @rôle @rôle ...` | Boutons d'auto-rôles (25 rôles max). |
| `+rolemenu <titre> \| @rôle @rôle ...` | Menu déroulant d'auto-rôles. |
| `+reactionrole <id du message\|réponse> <emoji> <rôle>` | Ajouter un rôle-réaction à un message. |
| `+welcome <#salon\|off\|message <texte>\|image on/off\|dm <texte\|off>\|test>` | Messages de bienvenue avec une carte image. Variables : {user} {tag} {username} {server} {count} {inviter} |
| `+goodbye <#salon\|off\|message <texte>>` | Messages de départ. |
| `+autorole <rôle\|list\|clear> [bots]` | Rôles donnés à l'arrivée (ajoute "bots" pour les rôles des bots). |
| `+starboard <#salon\|off> [seuil] [emoji]` | Configurer le starboard. |
| `+counting <#salon\|off>` | Salon du jeu de comptage. |
| `+autoresponder <add\|remove\|list> <déclencheur> \| <réponse> [\| exact]` | Réponses automatiques à des mots-clés. |
| `+tag <nom>` | Afficher un tag enregistré. |
| `+tagcreate <nom> <contenu>` | Créer un tag. |
| `+tagdelete <nom>` | Supprimer un tag. |
| `+tags` | Liste des tags. |
| `+afk [raison]` | Te mettre en AFK. |
| `+remind <durée> <texte>` | Créer un rappel. |
| `+reminders` | Tes rappels en attente. |
| `+sticky <texte\|off>` | Message qui reste toujours en bas du salon. |
| `+say <texte>` | Faire parler le bot. |
| `+embed <titre> \| <description> \| [url image] \| [footer]` | Envoyer un embed perso. |
| `+announce <#salon> <texte>` | Envoyer une annonce. |
| `+dm <membre\|réponse> <texte>` | Envoyer un MP à un membre via le bot. |
| `+invites [membre\|réponse]` | Nombre d'invitations. |
| `+inviter [membre\|réponse]` | Qui a invité un membre. |
| `+invitetop` | Classement des invitations. |

### Fun & bar

| Commande | Ce que ça fait |
|---|---|
| `+8ball <question>` | Pose une question à la boule magique. |
| `+coin` | Pile ou face. |
| `+roll [NdM]` | Lance des dés, ex. 2d6. |
| `+rate <truc>` | Note un truc sur 10. |
| `+ship <membre> [membre\|réponse]` | Compatibilité amoureuse. |
| `+rps [membre\|réponse]` | Pierre-feuille-ciseaux contre le bot ou un membre. |
| `+tictactoe <membre\|réponse>` | Morpion contre un membre. |
| `+guess` | Devine un nombre entre 1 et 100 en 7 essais. |
| `+fasttype` | Le premier à taper la phrase gagne. |
| `+trivia` | Question de culture G avec une récompense. |
| `+hangman` | Pendu : devine les lettres dans le chat. |
| `+wyr` | Tu préfères. |
| `+truth` | Question action ou vérité : vérité. |
| `+dare` | Question action ou vérité : action. |
| `+mock <texte\|réponse>` | tExTe MoQuEuR. |
| `+clap <texte>` | Ajoute 👏 entre les mots. |
| `+emojify <texte>` | Texte en lettres emoji. |
| `+spoiler <texte>` | Chaque lettre en spoiler. |
| `+howcool [membre\|réponse]` | Coolomètre. |
| `+iq [membre\|réponse]` | Test de QI 100% scientifique. |
| `+bar` | La carte du bar. |
| `+drink <boisson> [membre\|réponse]` | Commande un verre pour toi ou offre-le à quelqu'un. |
| `+drunk [membre\|réponse]` | Alcootest. |
| `+tab [membre\|réponse]` | L'ardoise et la boisson préférée. |
| `+drinkers` | Les plus gros buveurs du serveur. |
| `+drunktext <texte>` | Dis un truc comme après quelques verres. |
| `+cheers [membre\|réponse]` | Lève ton verre. |
| `+burp` | Très nécessaire. |
| `+water` | Bois un verre d'eau pour dessoûler un peu. |
| `+hangover` | Le lendemain matin. |
| `+uber` | Rentre chez toi en VTC. Résultats variables. |
| `+barfight <membre\|réponse>` | Lance une bagarre de bar. Rien de bon n'en sort. |
| `+lastcall` | Dernière tournée. Paie un verre aux derniers qui ont parlé. |
| `+shots <membre\|réponse> [mise]` | Shot pour shot. Le premier qui tombe a perdu. |
| `+high [membre\|réponse]` | Vérifie un boost de pochon actif. |
| `+munchies` | La dalle sans raison. |
| `+gofast` | Convoi d’équipe : 5 épreuves, 3 vies, 4 minutes, 2 à 5 joueurs. |

### Actions

| Commande | Ce que ça fait |
|---|---|
| `+hug [membre\|réponse]` | Faire un câlin à quelqu'un. |
| `+pat [membre\|réponse]` | Tapoter la tête de quelqu'un. |
| `+slap [membre\|réponse]` | Gifler quelqu'un. |
| `+kiss [membre\|réponse]` | Embrasser quelqu'un. |
| `+poke [membre\|réponse]` | Poker quelqu'un. |
| `+bite [membre\|réponse]` | Mordre quelqu'un. |
| `+cuddle [membre\|réponse]` | Câliner quelqu'un. |
| `+highfive [membre\|réponse]` | Taper dans la main de quelqu'un. |
| `+wave [membre\|réponse]` | Faire coucou à quelqu'un. |
| `+punch [membre\|réponse]` | Frapper quelqu'un. |
| `+tickle [membre\|réponse]` | Chatouiller quelqu'un. |
| `+feed [membre\|réponse]` | Nourrir quelqu'un. |
| `+handhold [membre\|réponse]` | Tenir la main de quelqu'un. |
| `+handshake [membre\|réponse]` | Serrer la main de quelqu'un. |
| `+peck [membre\|réponse]` | Petit bisou à quelqu'un. |
| `+shoot [membre\|réponse]` | Tirer sur quelqu'un. |
| `+stare [membre\|réponse]` | Fixer quelqu'un. |
| `+yeet [membre\|réponse]` | Balancer quelqu'un. |
| `+bonk [membre\|réponse]` | Bonk quelqu'un. |
| `+nom [membre\|réponse]` | Grignoter quelqu'un. |
| `+baka [membre\|réponse]` | Traiter quelqu'un de baka. |
| `+wink [membre\|réponse]` | Faire un clin d'œil. |
| `+smug [membre\|réponse]` | Faire le malin. |
| `+blush [membre\|réponse]` | Rougir. |
| `+cry [membre\|réponse]` | Pleurer. |
| `+dance [membre\|réponse]` | Danser. |
| `+laugh [membre\|réponse]` | Rigoler. |
| `+smile [membre\|réponse]` | Sourire. |
| `+pout [membre\|réponse]` | Bouder. |
| `+shrug [membre\|réponse]` | Hausser les épaules. |
| `+sleep [membre\|réponse]` | Dormir. |
| `+think [membre\|réponse]` | Réfléchir. |
| `+thumbsup [membre\|réponse]` | Lever le pouce. |
| `+yawn [membre\|réponse]` | Bâiller. |
| `+facepalm [membre\|réponse]` | Facepalm. |
| `+happy [membre\|réponse]` | Être content. |
| `+bored [membre\|réponse]` | S'ennuyer. |
| `+nod [membre\|réponse]` | Hocher la tête. |
| `+nope [membre\|réponse]` | Dire non. |
| `+lurk [membre\|réponse]` | Observer dans l'ombre. |
| `+angry [membre\|réponse]` | Être vénère. |
| `+run [membre\|réponse]` | Fuir. |
| `+salute [membre\|réponse]` | Saluer. |
| `+tableflip [membre\|réponse]` | Retourner une table. |

### Utilitaires

| Commande | Ce que ça fait |
|---|---|
| `+userinfo [membre\|réponse]` | Infos sur un membre. |
| `+avatar [membre\|réponse]` | Avatar d'un membre. |
| `+banner [membre\|réponse]` | Bannière d'un membre. |
| `+serverinfo` | Infos sur le serveur. |
| `+servericon` | Icône du serveur. |
| `+serverbanner` | Bannière du serveur. |
| `+membercount` | Nombre de membres. |
| `+roleinfo <rôle>` | Infos sur un rôle. |
| `+inrole <rôle>` | Membres qui ont un rôle. |
| `+roles` | Liste des rôles du serveur. |
| `+channelinfo [#salon]` | Infos sur un salon. |
| `+emojis` | Liste des emojis du serveur. |
| `+emojiinfo <emoji>` | Agrandir un emoji perso. |
| `+addemoji <emoji\|url> [nom]` | Ajouter un emoji au serveur. |
| `+boosters` | Boosters du serveur. |
| `+botinfo` | À propos du bot. |
| `+invite` | Lien d'invitation du bot. |
| `+snipe [index]` | Dernier message supprimé dans ce salon. |
| `+editsnipe [index]` | Dernier message modifié dans ce salon. |
| `+clearsnipe` | Vider les snipes. |
| `+firstmessage` | Premier message de ce salon. |
| `+permissions [membre\|réponse]` | Permissions d'un membre dans ce salon. |
| `+joinposition [membre\|réponse]` | Position d'arrivée. |
| `+calc <calcul>` | Calculatrice. |
| `+timestamp <durée à partir de maintenant>` | Timestamps Discord pour un moment donné. |
| `+color <hex>` | Aperçu d'une couleur. |
| `+choose <a> \| <b> \| ...` | Choisir une option au hasard. |
| `+random <min> <max>` | Nombre aléatoire. |
| `+base64 <encode\|decode> <texte>` | Base64. |
| `+binary <texte>` | Texte en binaire. |
| `+reverse <texte>` | Inverser un texte. |
| `+charcount <texte>` | Compter les caractères et les mots. |
| `+upper <texte>` | MAJUSCULES. |
| `+lower <texte>` | minuscules. |
| `+id [membre\|réponse]` | Récupérer un ID. |
| `+created [membre\|réponse]` | Date de création du compte. |
| `+snowflake <id>` | Décoder la date d'un ID Discord. |
| `+servers` | Serveurs où est le bot. |
| `+stealsticker (réponds à un sticker)` | Ajouter le sticker du message auquel tu réponds. |
| `+perm-names` | Tous les noms de permissions. |

### Infos

| Commande | Ce que ça fait |
|---|---|
| `+help [commande\|catégorie]` | Panneau d'aide interactif. |
| `+ping` | Latence du bot. |
| `+uptime` | Depuis combien de temps le bot est en ligne. |

## Licence

MIT
