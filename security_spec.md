# Spécification de sécurité Firestore — Candid

## 1. Invariants de données

1. **Isolation stricte par propriétaire** : Un utilisateur ne peut lire, créer, modifier ou supprimer que les documents sous `/users/{userId}` où `userId == request.auth.uid` et `request.auth.token.email_verified == true`.
2. **Protection des informations personnelles (PII)** : L'e-mail stocké dans `/users/{userId}` n'est accessible qu'au propriétaire lui-même (`isOwner(userId)`), jamais en lecture globale `isSignedIn()`.
3. **Porte maîtresse relationnelle** : Toute création/modification/suppression dans `fasts`, `weights` ou `reminders` exige l'existence du document parent `/users/{userId}` appartenant à `request.auth.uid`.
4. **Immuabilité temporelle et identitaire** : `ownerId` et `createdAt` ne peuvent jamais être modifiés après la création. `createdAt == request.time` à la création, `updatedAt == request.time` à chaque écriture.
5. **Verrouillage d'état terminal** : Une session de jeûne (`fasts/{fastId}`) passée au statut `'completed'` ne peut plus être modifiée (elle peut uniquement être consultée ou supprimée).
6. **Bornes strictes et anti-shadow** : Aucun champ non déclaré n'est accepté (`hasOnly`). Toutes les chaînes, listes et valeurs numériques respectent des bornes explicites.

## 2. Les 12 charges utiles hostiles (« Dirty Dozen »)

1. **Usurpation d'identité (profil)** : `POST /users/alice` avec `{ ownerId: "bob", ... }` -> REFUSÉ.
2. **E-mail non vérifié** : `POST /users/alice` avec `token.email_verified = false` -> REFUSÉ.
3. **Fuite PII inter-utilisateurs** : `GET /users/alice` par `bob` -> REFUSÉ.
4. **Liste sans filtre propriétaire** : `LIST /users/alice/fasts` par `bob` -> REFUSÉ.
5. **Shadow Update (champ fantôme)** : `UPDATE /users/alice` avec `{ isAdmin: true, updatedAt: serverTime }` -> REFUSÉ.
6. **Injection d'ID géant (ID poisoning)** : `CREATE /users/alice/weights/<150 chars>` -> REFUSÉ.
7. **Horodatage falsifié** : `CREATE /users/alice/weights/w1` avec `createdAt: 2020-01-01` -> REFUSÉ.
8. **Empoisonnement de valeur (poids aberrant)** : `CREATE /users/alice/weights/w2` avec `weightKg: 9999` -> REFUSÉ.
9. **Modification d'une session terminée** : `UPDATE /users/alice/fasts/f1` lorsque `existing.status == 'completed'` -> REFUSÉ.
10. **Rétrogradation de statut** : `UPDATE /users/alice/fasts/f1` de `'completed'` vers `'active'` -> REFUSÉ.
11. **Tableau de jours surdimensionné** : `CREATE /users/alice/reminders/r1` avec `daysOfWeek: [0,1,2,3,4,5,6,7,8]` -> REFUSÉ.
12. **Expression d'heure invalide** : `CREATE /users/alice/reminders/r2` avec `timeOfDay: "25:99"` -> REFUSÉ.
