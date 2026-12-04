/** Code de départ de chaque éditeur libre. */

export const EXEMPLE_PYTHON = `# Écrivez votre code ici, puis cliquez sur « Exécuter » (ou Ctrl+Entrée).
prenom = input("Comment vous appelez-vous ? ")
print(f"Bonjour {prenom} !")

for i in range(1, 6):
    print(i, "x 7 =", i * 7)
`;

export const EXEMPLE_C = `#include <stdio.h>
#include <unistd.h>

void ft_putchar(char c)
{
    write(1, &c, 1);
}

int main(void)
{
    int age;

    printf("Quel âge avez-vous ? ");
    scanf("%d", &age);
    printf("Dans 10 ans, vous aurez %d ans.\\n", age + 10);

    for (char c = 'a'; c <= 'z'; c++)
        ft_putchar(c);
    ft_putchar('\\n');
    return 0;
}
`;

export const EXEMPLE_CPP = `#include <iostream>
#include <string>
#include <vector>

int main()
{
    std::string prenom;
    std::cout << "Comment vous appelez-vous ? ";
    std::getline(std::cin, prenom);

    std::vector<int> notes = {12, 15, 9, 18};
    int total = 0;
    for (int note : notes)
        total += note;

    std::cout << "Bonjour " << prenom << ", votre moyenne est de "
              << total / static_cast<double>(notes.size()) << "/20." << std::endl;
    return 0;
}
`;

export const EXEMPLE_PHP: Record<string, string> = {
  'index.php': `<?php
session_start();
$_SESSION['visites'] = ($_SESSION['visites'] ?? 0) + 1;

// Serveur MySQL simulé : hôte localhost, utilisateur root, mot de passe vide
// (les réglages par défaut de XAMPP et de Laragon).
$serveur = new PDO('mysql:host=localhost', 'root', '');
$serveur->exec('CREATE DATABASE IF NOT EXISTS livre_dor');

$pdo = new PDO('mysql:host=localhost;dbname=livre_dor;charset=utf8mb4', 'root', '');
$pdo->exec('CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    auteur VARCHAR(50) NOT NULL,
    contenu TEXT NOT NULL,
    cree_le DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB');

if ($_SERVER['REQUEST_METHOD'] === 'POST' && trim($_POST['auteur'] ?? '') !== '') {
    $requete = $pdo->prepare('INSERT INTO messages (auteur, contenu) VALUES (?, ?)');
    $requete->execute([$_POST['auteur'], $_POST['contenu']]);
    header('Location: index.php');
    exit;
}

$messages = $pdo->query('SELECT * FROM messages ORDER BY id DESC')->fetchAll();
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Livre d'or</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Livre d'or</h1>
  <p>Vous avez ouvert cette page <?= $_SESSION['visites'] ?> fois.</p>

  <form method="post">
    <input name="auteur" placeholder="Votre prénom" required>
    <textarea name="contenu" placeholder="Votre message" required></textarea>
    <button type="submit">Publier</button>
  </form>

  <?php foreach ($messages as $message): ?>
    <article>
      <strong><?= htmlspecialchars($message['auteur']) ?></strong>
      <p><?= nl2br(htmlspecialchars($message['contenu'])) ?></p>
    </article>
  <?php endforeach; ?>
</body>
</html>
`,
  'style.css': `body {
  font-family: system-ui, sans-serif;
  max-width: 560px;
  margin: 32px auto;
  padding: 0 16px;
  color: #1d2733;
}

form {
  display: grid;
  gap: 8px;
  margin: 24px 0;
}

input,
textarea,
button {
  font: inherit;
  padding: 8px 10px;
}

article {
  border-top: 1px solid #d5dce3;
  padding: 12px 0;
}
`,
};
