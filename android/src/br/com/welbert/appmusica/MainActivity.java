package br.com.welbert.appmusica;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Collections;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Mostra a página do App Música e, por cima, os sites de cifra. */
public class MainActivity extends Activity {
    /** Endereço interno: nada sai para a internet, os arquivos vêm de dentro do app. */
    private static final String BASE = "https://appassets.androidplatform.net/";
    /** Para onde o site.js manda a cifra; aqui o app intercepta antes de abrir. */
    private static final String CHEGADA = "http://localhost:8123/#importar=";
    private static final Pattern SITES = Pattern.compile(
        "^https://([\\w-]+\\.)*(cifraclub\\.com\\.br|cifras\\.com\\.br|ultimate-guitar\\.com|bananacifras\\.com|palcomp3\\.com\\.br)(/.*)?$");
    private static final int PEDIR_ARQUIVO = 1, PEDIR_PASTA = 2, PEDIR_DESTINO = 3;
    private static final int AO_MESMO_TEMPO = 2;

    private final Handler tela = new Handler(Looper.getMainLooper());
    private FrameLayout raiz;
    private WebView app, site;
    private LinearLayout painelSite;
    private TextView tituloSite;
    private String siteJs;
    /** Versão baixada em uso; null = a que veio no app instalado. */
    private volatile ZipFile baixada;
    private ValueCallback<Uri[]> esperaArquivo;
    private String textoExportar;
    private final ArrayDeque<Runnable> fila = new ArrayDeque<>();
    private int lendo = 0;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        escolherVersao();
        raiz = new FrameLayout(this);
        app = novaWebView();
        app.addJavascriptInterface(new Ponte(), "AppNativo");
        app.setWebViewClient(new ClienteApp());
        app.setWebChromeClient(new Janelas());
        raiz.addView(app, cheio());
        setContentView(raiz);
        abrirPagina();
        avisarNavegadorAntigo();
    }

    /** A página usa recursos do Chrome 123 em diante; em aparelho antigo ele se atualiza pela Play Store. */
    private void avisarNavegadorAntigo() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || Integer.parseInt(p.versionName.split("\\.")[0]) >= 123) return;
        new AlertDialog.Builder(this).setMessage("Para o App Música funcionar, atualize o \"Android System WebView\" e o \"Google Chrome\" na Play Store e abra o app de novo.")
            .setPositiveButton("OK", null).show();
    }

    private byte[] lerAsset(String nome) throws IOException {
        ZipFile z = baixada;
        ZipEntry item = z == null ? null : z.getEntry("assets/" + nome);
        if (z != null && item == null) throw new FileNotFoundException(nome);
        try (InputStream e = z == null ? getAssets().open(nome) : z.getInputStream(item)) {
            // InputStream.readAllBytes só existe a partir do Android 13.
            ByteArrayOutputStream s = new ByteArrayOutputStream();
            byte[] parte = new byte[8192];
            for (int n; (n = e.read(parte)) > 0; ) s.write(parte, 0, n);
            return s.toByteArray();
        }
    }

    private static FrameLayout.LayoutParams cheio() {
        return new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
    }

    private WebView novaWebView() {
        WebView w = new WebView(this);
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setDomStorageEnabled(true);
        w.getSettings().setAllowFileAccess(false);
        w.getSettings().setAllowContentAccess(false);
        w.getSettings().setTextZoom(100);
        w.setBackgroundColor(getColor(R.color.fundo));
        return w;
    }

    private void js(String codigo) {
        app.evaluateJavascript(codigo, null);
    }

    @Override
    public void onWindowFocusChanged(boolean temFoco) {
        super.onWindowFocusChanged(temFoco);
        if (temFoco) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override
    public void onBackPressed() {
        if (painelSite != null) {
            if (site.canGoBack()) site.goBack(); else fecharSite();
            return;
        }
        app.evaluateJavascript("window.aoVoltar ? aoVoltar() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        fecharSite();
        app.destroy();
    }

    /* ---------- atualização ---------- */
    // O próprio AppMusica.apk é baixado, conferido e só a página dele é usada: não precisa instalar de novo.

    private static final String ATUALIZACAO = "https://api.github.com/repos/welbertalmeidasouza-sudo/app-musica/contents/AppMusica.apk";
    private static final int LIMITE = 20_000_000;
    /** Ajuste "teste": 0 = versão boa, 1 = acabou de chegar, 2 = abriu e a página ainda não confirmou. */
    private static final String TESTE = "teste";

    private File arquivo(String nome) { return new File(getFilesDir(), nome); }

    private PackageInfo instalado() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES | PackageManager.GET_META_DATA);
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    /** null se o arquivo não existe, está incompleto ou foi mexido (o Android confere a assinatura ao ler). */
    private PackageInfo ler(File apk) {
        return apk.exists() ? getPackageManager().getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES | PackageManager.GET_META_DATA) : null;
    }

    private static String nativo(PackageInfo p) {
        return p.applicationInfo.metaData == null ? "" : p.applicationInfo.metaData.getString("nativo", "");
    }

    private void escolherVersao() {
        baixada = null;
        File atual = arquivo("atual.apk");
        PackageInfo eu = instalado(), nova = ler(atual);
        if (nova == null || nova.versionCode <= eu.versionCode || !nativo(nova).equals(nativo(eu))) {
            atual.delete();
            arquivo("anterior.apk").delete();
            ajustes().edit().putInt(TESTE, 0).commit();
        } else if (ajustes().getInt(TESTE, 0) == 2) {
            desfazer();
            return;
        } else try {
            baixada = new ZipFile(atual);
        } catch (IOException e) {
            Log.w("AppMusica", "Versão baixada ilegível", e);
        }
        try {
            siteJs = "if(!window.__appMusica){window.__appMusica=1;" + new String(lerAsset("site.js"), StandardCharsets.UTF_8) + "}";
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Volta para a versão baixada antes ou, sem ela, para a que veio no app instalado. */
    private void desfazer() {
        ajustes().edit().putInt(TESTE, 0).commit();
        arquivo("atual.apk").delete();
        arquivo("anterior.apk").renameTo(arquivo("atual.apk"));
        escolherVersao();
    }

    private void abrirPagina() {
        app.loadUrl(BASE + "index.html");
        if (ajustes().getInt(TESTE, 0) != 1) return;
        ajustes().edit().putInt(TESTE, 2).commit();
        tela.postDelayed(() -> {
            if (isDestroyed() || ajustes().getInt(TESTE, 0) != 2) return;
            desfazer();
            abrirPagina();
            new AlertDialog.Builder(this).setMessage("A versão nova não abriu direito. Voltei para a anterior; suas músicas estão salvas.").setPositiveButton("OK", null).show();
        }, 15000);
    }

    /** "nova", "atual", "instalar" (mudou a parte Android) ou "invalida". */
    private String baixarNova() throws IOException {
        File chegou = arquivo("nova.apk");
        HttpURLConnection c = (HttpURLConnection) new URL(ATUALIZACAO).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestProperty("Accept", "application/vnd.github.raw");
        c.setRequestProperty("User-Agent", "AppMusica");
        try {
            if (c.getResponseCode() != 200) throw new IOException("resposta " + c.getResponseCode());
            try (InputStream e = c.getInputStream(); OutputStream s = new FileOutputStream(chegou)) {
                byte[] parte = new byte[8192];
                int total = 0;
                for (int n; (n = e.read(parte)) > 0; ) {
                    if ((total += n) > LIMITE) throw new IOException("arquivo grande demais");
                    s.write(parte, 0, n);
                }
            }
        } finally {
            c.disconnect();
        }
        PackageInfo eu = instalado(), nova = ler(chegou), atual = ler(arquivo("atual.apk"));
        String r = nova == null || !getPackageName().equals(nova.packageName) || nova.signatures == null || !Arrays.equals(eu.signatures, nova.signatures) ? "invalida"
            : nova.versionCode <= Math.max(eu.versionCode, atual == null ? 0 : atual.versionCode) ? "atual"
            : !nativo(eu).equals(nativo(nova)) ? "instalar" : "nova";
        if (!r.equals("nova")) chegou.delete();
        return r;
    }

    /* ---------- página do app ---------- */

    private class ClienteApp extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String url = r.getUrl().toString();
            if (!url.startsWith(BASE)) return null;
            String nome = r.getUrl().getPath().substring(1);
            String tipo = nome.endsWith(".js") ? "text/javascript" : nome.endsWith(".svg") ? "image/svg+xml"
                : nome.endsWith(".webmanifest") ? "application/manifest+json" : "text/html";
            try {
                // no-store: depois de atualizar, nada da versão velha pode sobrar.
                return new WebResourceResponse(tipo, "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"),
                    new java.io.ByteArrayInputStream(lerAsset(nome)));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Nao existe", Collections.emptyMap(), null);
            }
        }

        // A página do app nunca sai dela mesma: site de cifra abre por cima.
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            String url = r.getUrl().toString();
            if (url.startsWith(BASE)) return false;
            if (SITES.matcher(url).matches()) abrirSite(url);
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate();
            return true;
        }
    }

    private class Janelas extends WebChromeClient {
        private AlertDialog.Builder janela(String msg, JsResult r) {
            return new AlertDialog.Builder(MainActivity.this).setMessage(msg).setOnCancelListener(d -> r.cancel());
        }

        @Override
        public boolean onJsAlert(WebView v, String url, String msg, JsResult r) {
            janela(msg, r).setPositiveButton("OK", (d, b) -> r.confirm()).show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView v, String url, String msg, JsResult r) {
            janela(msg, r).setPositiveButton("Sim", (d, b) -> r.confirm()).setNegativeButton("Não", (d, b) -> r.cancel()).show();
            return true;
        }

        @Override
        public boolean onJsPrompt(WebView v, String url, String msg, String padrao, JsPromptResult r) {
            EditText campo = new EditText(MainActivity.this);
            campo.setSingleLine();
            campo.setText(padrao);
            janela(msg, r).setView(campo).setPositiveButton("OK", (d, b) -> r.confirm(campo.getText().toString()))
                .setNegativeButton("Cancelar", (d, b) -> r.cancel()).show();
            campo.requestFocus();
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> resposta, FileChooserParams p) {
            if (esperaArquivo != null) esperaArquivo.onReceiveValue(null);
            esperaArquivo = resposta;
            // Alguns gerenciadores não reconhecem .json, então aceita qualquer tipo; a página confere o conteúdo.
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PEDIR_ARQUIVO);
            return true;
        }
    }

    /* ---------- sites de cifra ---------- */

    private interface AoChegar { void cifra(String codificada); }

    /** Lê a cifra com o mesmo site.js da extensão. Sites não recebem o AppNativo. */
    private class ClienteSite extends WebViewClient {
        private final AoChegar aoChegar;

        ClienteSite(AoChegar aoChegar) { this.aoChegar = aoChegar; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            String url = r.getUrl().toString();
            if (r.isForMainFrame() && url.startsWith(CHEGADA)) {
                tela.post(() -> aoChegar.cifra(url.substring(CHEGADA.length())));
                return true;
            }
            // Propaganda não leva para fora dos sites de cifra nem abre outros apps.
            return r.isForMainFrame() ? !SITES.matcher(url).matches() : !url.startsWith("http");
        }

        @Override
        public void onPageCommitVisible(WebView v, String url) { v.evaluateJavascript(siteJs, null); }

        @Override
        public void onPageFinished(WebView v, String url) { v.evaluateJavascript(siteJs, null); }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            tela.post(() -> { if (v == site) fecharSite(); });
            return true;
        }
    }

    private void abrirSite(String url) {
        fecharSite();
        site = novaWebView();
        site.setBackgroundColor(0xffffffff);
        site.setWebViewClient(new ClienteSite(cifra -> {
            fecharSite();
            js("location.hash=" + JSONObject.quote("#importar=" + cifra));
        }) {
            @Override
            public void onPageStarted(WebView v, String u, Bitmap i) { if (tituloSite != null) tituloSite.setText("Abrindo…"); }

            @Override
            public void onPageFinished(WebView v, String u) {
                super.onPageFinished(v, u);
                if (tituloSite != null) tituloSite.setText(v.getTitle());
            }
        });
        float dp = getResources().getDisplayMetrics().density;
        Button voltar = new Button(this);
        voltar.setText("Voltar ao app");
        voltar.setAllCaps(false);
        voltar.setOnClickListener(v -> fecharSite());
        tituloSite = new TextView(this);
        tituloSite.setSingleLine();
        tituloSite.setTextSize(16);
        tituloSite.setPadding((int) (16 * dp), 0, (int) (16 * dp), 0);
        LinearLayout barra = new LinearLayout(this);
        barra.setGravity(Gravity.CENTER_VERTICAL);
        barra.setPadding((int) (8 * dp), 0, 0, 0);
        barra.addView(voltar);
        barra.addView(tituloSite, new LinearLayout.LayoutParams(0, -2, 1));
        painelSite = new LinearLayout(this);
        painelSite.setOrientation(LinearLayout.VERTICAL);
        painelSite.setBackgroundColor(getColor(R.color.fundo));
        painelSite.addView(barra, new LinearLayout.LayoutParams(-1, (int) (56 * dp)));
        painelSite.addView(site, new LinearLayout.LayoutParams(-1, 0, 1));
        raiz.addView(painelSite, cheio());
        site.requestFocus();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(raiz.getWindowToken(), 0);
        site.loadUrl(url);
    }

    private void fecharSite() {
        if (painelSite == null) return;
        raiz.removeView(painelSite);
        painelSite.removeAllViews();
        site.destroy();
        painelSite = null;
        site = null;
        tituloSite = null;
    }

    /** Lê a cifra numa página escondida atrás do app, sem sair da lista. */
    private void lerEscondido(String url, int pedido) {
        lendo++;
        WebView w = novaWebView();
        boolean[] acabou = {false};
        ValueCallback<String> terminar = resposta -> {
            if (acabou[0]) return;
            acabou[0] = true;
            js("postMessage({tipo:'importada',pedido:" + pedido + "," + resposta + "},location.origin)");
            raiz.removeView(w);
            w.destroy();
            lendo--;
            proximo();
        };
        String erro = "erro:'Não consegui ler a cifra. Toque no nome da música para abrir e importar por lá.'";
        w.setWebViewClient(new ClienteSite(cifra -> terminar.onReceiveValue("cifra:JSON.parse(decodeURIComponent(" + JSONObject.quote(cifra) + "))")) {
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                tela.post(() -> terminar.onReceiveValue(erro));
                return true;
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView v, String u, String m, JsResult r) { r.cancel(); return true; }
        });
        w.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        raiz.addView(w, 0, cheio());
        w.loadUrl(url.split("#")[0] + "#app-musica");
        tela.postDelayed(() -> terminar.onReceiveValue(erro), 25000);
    }

    private void proximo() {
        if (lendo < AO_MESMO_TEMPO && !fila.isEmpty()) fila.poll().run();
    }

    /* ---------- o que a página pode pedir ao Android ---------- */

    private class Ponte {
        @JavascriptInterface
        public String versao() {
            PackageInfo p = baixada == null ? null : ler(arquivo("atual.apk"));
            return (p == null ? instalado() : p).versionName;
        }

        @JavascriptInterface
        public boolean podeVoltar() { return baixada != null; }

        @JavascriptInterface
        public void procurarAtualizacao() {
            new Thread(() -> {
                String r;
                try {
                    r = baixarNova();
                } catch (IOException e) {
                    Log.w("AppMusica", "Atualização falhou", e);
                    r = "erro";
                }
                String resposta = r;
                tela.post(() -> js("respostaAtualizacao(" + JSONObject.quote(resposta) + ")"));
            }).start();
        }

        @JavascriptInterface
        public void usarNova() {
            tela.post(() -> {
                if (!arquivo("nova.apk").exists()) return;
                arquivo("atual.apk").renameTo(arquivo("anterior.apk"));
                arquivo("nova.apk").renameTo(arquivo("atual.apk"));
                ajustes().edit().putInt(TESTE, 1).commit();
                escolherVersao();
                abrirPagina();
            });
        }

        @JavascriptInterface
        public void voltarVersao() {
            tela.post(() -> {
                desfazer();
                abrirPagina();
            });
        }

        /** A página terminou de abrir: a versão baixada funciona. */
        @JavascriptInterface
        public void abriuBem() { ajustes().edit().putInt(TESTE, 0).commit(); }

        @JavascriptInterface
        public void importar(String url, int pedido) {
            tela.post(() -> {
                if (!SITES.matcher(url).matches()) {
                    js("postMessage({tipo:'importada',pedido:" + pedido + ",erro:'Este site não é aceito.'},location.origin)");
                    return;
                }
                fila.add(() -> lerEscondido(url, pedido));
                proximo();
            });
        }

        @JavascriptInterface
        public void telaLigada(boolean sim) {
            tela.post(() -> {
                if (sim) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void exportar(String nome, String texto) {
            tela.post(() -> {
                textoExportar = texto;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, nome), PEDIR_DESTINO);
            });
        }

        @JavascriptInterface
        public void escolherPasta() {
            tela.post(() -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), PEDIR_PASTA));
        }

        @JavascriptInterface
        public boolean pastaLiberada() {
            Uri pasta = pasta();
            if (pasta == null) return false;
            for (UriPermission p : getContentResolver().getPersistedUriPermissions())
                if (p.isWritePermission() && p.getUri().equals(pasta)) return true;
            return false;
        }

        @JavascriptInterface
        public boolean gravarNaPasta(String nome, String texto) {
            try {
                Uri pasta = pasta();
                String id = DocumentsContract.getTreeDocumentId(pasta);
                Uri destino = null;
                try (Cursor c = getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(pasta, id),
                    new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
                    while (c != null && c.moveToNext())
                        if (nome.equals(c.getString(1))) destino = DocumentsContract.buildDocumentUriUsingTree(pasta, c.getString(0));
                }
                if (destino == null)
                    destino = DocumentsContract.createDocument(getContentResolver(), DocumentsContract.buildDocumentUriUsingTree(pasta, id), "application/json", nome);
                gravar(destino, texto);
                return true;
            } catch (Exception e) {
                Log.w("AppMusica", "Backup automático falhou", e);
                return false;
            }
        }
    }

    private SharedPreferences ajustes() { return getPreferences(MODE_PRIVATE); }

    private Uri pasta() {
        String s = ajustes().getString("pasta", null);
        return s == null ? null : Uri.parse(s);
    }

    private void gravar(Uri destino, String texto) throws IOException {
        try (OutputStream s = getContentResolver().openOutputStream(destino, "wt")) {
            s.write(texto.getBytes(StandardCharsets.UTF_8));
        }
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        Uri uri = resultado == RESULT_OK && dados != null ? dados.getData() : null;
        if (pedido == PEDIR_ARQUIVO && esperaArquivo != null) {
            esperaArquivo.onReceiveValue(uri == null ? null : new Uri[]{uri});
            esperaArquivo = null;
        } else if (pedido == PEDIR_PASTA) {
            String nome = null;
            if (uri != null) {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                ajustes().edit().putString("pasta", uri.toString()).apply();
                String id = DocumentsContract.getTreeDocumentId(uri);
                nome = id.substring(id.lastIndexOf(':') + 1);
                if (nome.isEmpty()) nome = "escolhida";
            }
            js("pastaEscolhida(" + (nome == null ? "null" : JSONObject.quote(nome)) + ")");
        } else if (pedido == PEDIR_DESTINO && uri != null) {
            try {
                gravar(uri, textoExportar);
                new AlertDialog.Builder(this).setMessage("Base exportada.").setPositiveButton("OK", null).show();
            } catch (Exception e) {
                new AlertDialog.Builder(this).setMessage("Não consegui salvar o arquivo: " + e.getMessage()).setPositiveButton("OK", null).show();
            }
        }
    }
}
