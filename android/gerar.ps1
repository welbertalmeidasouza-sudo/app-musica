# Gera o AppMusica.apk a partir da página. Rode de novo sempre que a página mudar.
$ErrorActionPreference = 'Stop'
$ferramentas = "$HOME\android-ferramentas"
$env:JAVA_HOME = "$ferramentas\jdk"
$java = "$env:JAVA_HOME\bin"
$bt = "$ferramentas\sdk\build-tools\34.0.0"
$android = "$ferramentas\sdk\platforms\android-34\android.jar"
$projeto = Split-Path $PSScriptRoot
$obra = Join-Path ([IO.Path]::GetTempPath()) 'app-musica-obra'
function Rodar { $exe, $resto = $args; & $exe @resto; if ($LASTEXITCODE) { throw "Falhou: $exe" } }

if (Test-Path $obra) { Remove-Item $obra -Recurse -Force }
New-Item -ItemType Directory "$obra\assets", "$obra\classes", "$obra\dex" | Out-Null

# A página é a mesma do computador; só entra o nativo.js antes dela.
Copy-Item "$projeto\musica.js", "$projeto\icone.svg", "$projeto\manifest.webmanifest", "$projeto\importador\site.js", "$PSScriptRoot\nativo.js" "$obra\assets"
$pagina = [IO.File]::ReadAllText("$projeto\index.html")
$marca = '<script src="musica.js"></script>'
if (-not $pagina.Contains($marca)) { throw 'Não achei onde colocar o nativo.js na página' }
[IO.File]::WriteAllText("$obra\assets\index.html", $pagina.Replace($marca, '<script src="nativo.js"></script>' + "`n" + $marca))

# Marca da parte Android: se mudar, o app sabe que baixar só a página não basta.
$partes = @("$PSScriptRoot\AndroidManifest.xml") + (Get-ChildItem "$PSScriptRoot\src", "$PSScriptRoot\res" -Recurse -File | Sort-Object FullName | ForEach-Object FullName)
$soma = ($partes | ForEach-Object { (Get-FileHash $_).Hash }) -join ''
$nativo = 'n' + (Get-FileHash -InputStream ([IO.MemoryStream]::new([Text.Encoding]::ASCII.GetBytes($soma)))).Hash.Substring(0, 12)
[IO.File]::WriteAllText("$obra\AndroidManifest.xml", [IO.File]::ReadAllText("$PSScriptRoot\AndroidManifest.xml").Replace('"NATIVO"', "`"$nativo`""))

$versao = [int][math]::Floor(([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) / 60)
Rodar "$bt\aapt2.exe" compile --dir "$PSScriptRoot\res" -o "$obra\res.zip"
Rodar "$bt\aapt2.exe" link -o "$obra\base.apk" -I $android --manifest "$obra\AndroidManifest.xml" -A "$obra\assets" --java "$obra\gen" `
  --min-sdk-version 26 --target-sdk-version 34 --version-code $versao --version-name (Get-Date -Format 'yyyy.MM.dd-HHmm') "$obra\res.zip"
$fontes = Get-ChildItem "$PSScriptRoot\src", "$obra\gen" -Recurse -Filter *.java | ForEach-Object FullName
Rodar "$java\javac.exe" -nowarn -encoding UTF-8 --release 11 -cp $android -d "$obra\classes" @fontes
$classes = Get-ChildItem "$obra\classes" -Recurse -Filter *.class | ForEach-Object FullName
Rodar "$java\java.exe" -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $android --output "$obra\dex" @classes
Rodar "$java\jar.exe" uf "$obra\base.apk" -C "$obra\dex" classes.dex
Rodar "$bt\zipalign.exe" -f 4 "$obra\base.apk" "$obra\alinhado.apk"

# A chave identifica o app: sem ela o tablet não aceita atualizações por cima. Não apague nem compartilhe.
$chave = "$PSScriptRoot\chave.jks"
if (-not (Test-Path $chave)) {
  Rodar "$java\keytool.exe" -genkeypair -keystore $chave -storepass appmusica -alias app -keyalg RSA -keysize 2048 -validity 20000 -dname 'CN=App Musica'
}
Rodar "$java\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks $chave --ks-pass pass:appmusica --out "$projeto\AppMusica.apk" "$obra\alinhado.apk"
Remove-Item "$projeto\AppMusica.apk.idsig" -ErrorAction SilentlyContinue
Remove-Item $obra -Recurse -Force
"Pronto: $projeto\AppMusica.apk ({0:N0} KB)" -f ((Get-Item "$projeto\AppMusica.apk").Length / 1KB)
