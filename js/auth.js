/* =====================================================================
   FLYNOW GESTÃO — Autenticação (Auth)
   ---------------------------------------------------------------------
   Controla a tela de login/logout e a sessão do usuário. Depois de
   autenticado, carrega o perfil (empresa + papel) na tabela pública
   "users" e só então libera o restante da aplicação — nenhuma tela
   interna é renderizada sem uma empresa (company_id) resolvida.
   ===================================================================== */

const Auth = {
  state: {
    session: null,
    userId: null,
    nome: null,
    email: null,
    papel: null,
    companyId: null,
    empresaNome: null
  },

  async init(){
    // Logo aparece na tela de login mesmo antes de qualquer verificação de sessão
    const imgs = [document.getElementById('loginLogo'), document.getElementById('sidebarLogo')];
    imgs.forEach(img=>{ if(img) img.src = FLYNOW_LOGO_BASE64; });

    if(!SUPABASE_CONFIGURADO){
      this.mostrarErroConfiguracao();
      return;
    }

    supabaseClient.auth.onAuthStateChange((_evento, session)=>{
      // Reage a login/logout feitos em outra aba, expiração de sessão etc.
      if(!session){
        this.state = { session:null, userId:null, nome:null, email:null, papel:null, companyId:null, empresaNome:null };
        this.mostrarLogin();
      }
    });

    const { data, error } = await supabaseClient.auth.getSession();
    if(error || !data.session){
      this.mostrarLogin();
      return;
    }
    await this._entrarComSessao(data.session);
  },

  mostrarErroConfiguracao(){
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('appShell').style.display = 'none';
    const erro = document.getElementById('loginErro');
    erro.textContent = 'O sistema ainda não foi conectado a um banco de dados. Preencha js/supabase-config.js com a URL e a chave do seu projeto Supabase (veja as instruções no próprio arquivo e no README).';
    erro.classList.add('show');
    document.getElementById('formLogin').style.display = 'none';
  },

  mostrarLogin(){
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('appShell').style.display = 'none';
  },

  async entrar(){
    if(!SUPABASE_CONFIGURADO) return;
    const email = txtInput('loginEmail');
    const senha = document.getElementById('loginSenha').value;
    const erroEl = document.getElementById('loginErro');
    erroEl.classList.remove('show');
    if(!email || !senha){
      erroEl.textContent = 'Informe e-mail e senha.';
      erroEl.classList.add('show');
      return;
    }
    const btn = document.getElementById('btnEntrar');
    btn.disabled = true; btn.textContent = 'Entrando…';
    try{
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: senha });
      if(error){
        erroEl.textContent = 'E-mail ou senha inválidos. Se você esqueceu sua senha, use o link abaixo.';
        erroEl.classList.add('show');
        return;
      }
      await this._entrarComSessao(data.session);
    }catch(e){
      console.error(e);
      erroEl.textContent = 'Não foi possível conectar ao banco de dados agora. Tente novamente em instantes.';
      erroEl.classList.add('show');
    }finally{
      btn.disabled = false; btn.textContent = 'Entrar';
    }
  },

  /**
   * Depois de autenticar no Supabase Auth, busca o perfil na tabela
   * "users" (que traz company_id e papel). Se o perfil não existir,
   * o login é bloqueado — significa que a FLYNOW ainda não provisionou
   * esse usuário para nenhuma empresa.
   */
  async _entrarComSessao(session){
    const { data: perfil, error } = await supabaseClient
      .from('users')
      .select('id, nome, email, papel, company_id, companies(nome, faturamento_medio_mensal)')
      .eq('id', session.user.id)
      .single();

    if(error || !perfil){
      document.getElementById('loginErro').textContent = 'Este login não está vinculado a nenhuma empresa cadastrada na FLYNOW. Entre em contato com a FLYNOW Consultoria de Negócios.';
      document.getElementById('loginErro').classList.add('show');
      await supabaseClient.auth.signOut();
      return;
    }

    this.state = {
      session,
      userId: perfil.id,
      nome: perfil.nome,
      email: perfil.email,
      papel: perfil.papel,
      companyId: perfil.company_id,
      empresaNome: perfil.companies ? perfil.companies.nome : ''
    };
    console.log('[Auth] Sessão confirmada, perfil carregado:', this.state);

    supabaseClient.from('users').update({ ultimo_acesso: new Date().toISOString() }).eq('id', perfil.id).then(()=>{});

    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    // Fase 4, parte 79 — "onde tem FLYNOW GESTÃO fique o nome do cliente e
    // onde tem o nome do cliente fique flynow gestão". O nome da empresa já
    // está disponível aqui (veio junto com o login); a logo (que também
    // troca, ver App.atualizarMarcaSidebar) só fica pronta depois do
    // Store.init() — por isso o título já entra certo agora, e o resto da
    // marca (logo) é ajustado de novo logo que os dados da empresa chegam.
    document.getElementById('sidebarMarcaTitulo').textContent = this.state.empresaNome || 'FLYNOW GESTÃO';
    document.getElementById('sidebarEmpresaNome').textContent = 'FLYNOW GESTÃO';
    // Etapa 6.2: os valores gravados no banco continuam company_admin/
    // company_user (não renomeados, para não mexer em login que já
    // existe) — só o rótulo mostrado na tela virou Gerente/Atendente de
    // caixa, que é como o usuário pediu para chamar os dois papéis.
    const rotuloPapel = { flynow_admin: 'Admin FLYNOW', company_admin: 'Gerente', company_user: 'Colaborador' }[this.state.papel] || 'Usuário';
    document.getElementById('sidebarUserInfo').textContent = `${this.state.nome} · ${rotuloPapel}`;

    // Em alguns navegadores/extensões, este ponto do código pode rodar
    // um instante antes de js/app.js terminar de se registrar em
    // "window" (mesmo carregado por último) — em vez de desistir na
    // hora, espera um pouco (até 3s) antes de mostrar erro.
    const appPronto = await this._aguardarApp();
    if(appPronto){
      console.log('[Auth] Chamando App.iniciarAposLogin()…');
      App.iniciarAposLogin();
    }else{
      console.error('[Auth] App.iniciarAposLogin não existe — js/app.js não carregou corretamente (possível cache antigo ou extensão do navegador interferindo).');
      const root = document.getElementById('viewRoot');
      if(root){
        root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Erro ao carregar a aplicação (js/app.js). Force um recarregamento completo da página (Ctrl+F5 ou Ctrl+Shift+R) e tente novamente. Se persistir, tente numa janela anônima (para descartar extensões do navegador) ou em outro navegador.</span></div>`;
      }
    }
  },

  /**
   * Espera até 3s por App.iniciarAposLogin existir, checando a cada 50ms.
   * IMPORTANTE: "App" é declarado com "const" em app.js — variáveis
   * "const"/"let" no topo de um script NÃO viram propriedade de "window"
   * (diferente de "var" ou funções). Por isso o teste tem que ser feito
   * com "typeof App" (que enxerga o escopo global do documento), nunca
   * com "window.App" (que ficaria sempre undefined, mesmo com App pronto).
   */
  async _aguardarApp(timeoutMs){
    timeoutMs = timeoutMs || 3000;
    const inicio = Date.now();
    while(!(typeof App !== 'undefined' && typeof App.iniciarAposLogin === 'function')){
      if(Date.now() - inicio > timeoutMs) return false;
      await new Promise(r=>setTimeout(r, 50));
    }
    return true;
  },

  async sair(){
    if(supabaseClient) await supabaseClient.auth.signOut();
    location.hash = '';
    this.mostrarLogin();
  },

  async esqueciSenha(){
    const email = txtInput('loginEmail');
    if(!email){
      const erroEl = document.getElementById('loginErro');
      erroEl.textContent = 'Digite seu e-mail no campo acima e clique em "Esqueci minha senha" novamente.';
      erroEl.classList.add('show');
      return;
    }
    if(!SUPABASE_CONFIGURADO) return;
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email);
    const erroEl = document.getElementById('loginErro');
    erroEl.classList.add('show');
    erroEl.textContent = error
      ? 'Não foi possível enviar o e-mail de recuperação agora. Tente novamente.'
      : `Enviamos um e-mail para ${email} com instruções para redefinir sua senha.`;
  },

  mostrarAvisoContaNova(){
    const erroEl = document.getElementById('loginErro');
    erroEl.classList.add('show');
    erroEl.textContent = 'Nesta versão, as contas são criadas pela FLYNOW Consultoria de Negócios. Fale com a FLYNOW para cadastrar sua empresa.';
  }
};

document.addEventListener('DOMContentLoaded', ()=>Auth.init());
