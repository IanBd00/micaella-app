import { PrismaClient } from "@prisma/client";
import {
  DEFAULT_LOCAL_USER_EMAIL,
  DEFAULT_LOCAL_USER_NAME,
} from "../src/lib/domain/constants";

const prisma = new PrismaClient();

function addHours(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

async function main() {
  console.log("Seeding Micaella App (7º Período Medicina UVV · ABL)...");

  const user = await prisma.user.upsert({
    where: { email: DEFAULT_LOCAL_USER_EMAIL },
    update: {},
    create: {
      name: DEFAULT_LOCAL_USER_NAME,
      email: DEFAULT_LOCAL_USER_EMAIL,
      currentSemester: "7º Período · Medicina UVV (Método ABL)",
    },
  });

  const existingModules = await prisma.module.count({ where: { userId: user.id } });
  if (existingModules > 0) {
    console.log("Banco já contém dados. Seed preservado sem sobrescrever.");
    return;
  }

  const now = new Date();
  const weekStart = addDays(now, -2);
  const weekEnd = addDays(now, 4);

  // Módulo 1 — Ativo (Clínica Integrada & Urgências ABL)
  const mod1 = await prisma.module.create({
    data: {
      userId: user.id,
      title: "Módulo 1 · Síndromes Cardiorrespiratórias e Abdome Agudo",
      subtitle: "Casos Clínicos ABL — Mês 1",
      description:
        "Integração multidisciplinar entre Cardiologia, Pneumologia, Clínica Cirúrgica, Farmacologia e HAC no novo formato ABL do 7º período.",
      colorHex: "#0F5C52",
      startDate: addDays(now, -5),
      endDate: addDays(now, 25),
      isActive: true,
      orderIndex: 0,
    },
  });

  const week1 = await prisma.studyWeek.create({
    data: {
      moduleId: mod1.id,
      weekNumber: 1,
      title: "Semana 1 · Dor Torácica, Dispneia e Abdome Agudo",
      focusNote:
        "Prioridade máxima: fechamento da Tutoria de SCA até amanhã e preparo do caso cirúrgico.",
      startDate: weekStart,
      endDate: weekEnd,
    },
  });

  const week2 = await prisma.studyWeek.create({
    data: {
      moduleId: mod1.id,
      weekNumber: 2,
      title: "Semana 2 · Insuficiência Cardíaca e Sepse",
      focusNote: "Preparar roteiro ABL da semana seguinte e revisar antimicrobianos empíricos.",
      startDate: addDays(weekEnd, 1),
      endDate: addDays(weekEnd, 7),
    },
  });

  // Módulo 2 — Próximo mês
  const mod2 = await prisma.module.create({
    data: {
      userId: user.id,
      title: "Módulo 2 · Neurologia, Nefrologia e Terapia Intensiva",
      subtitle: "Casos Clínicos ABL — Mês 2",
      description: "Abordagem diagnóstica de AVC, lesão renal aguda e distúrbios hidroeletrolíticos.",
      colorHex: "#1F5673",
      startDate: addDays(now, 26),
      endDate: addDays(now, 56),
      isActive: false,
      orderIndex: 1,
    },
  });

  await prisma.studyWeek.create({
    data: {
      moduleId: mod2.id,
      weekNumber: 1,
      title: "Semana 1 · Déficit Neurológico Agudo e AVC",
      focusNote: "Protocolo de trombólise e janela terapêutica.",
      startDate: addDays(now, 26),
      endDate: addDays(now, 32),
    },
  });

  // Aulas da Semana 1 (Módulo 1)
  const tutoriaSca = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "Tutoria 01 · Síndrome Coronariana Aguda (IAMCSST vs SCASSST)",
      category: "TUTORIA",
      specialty: "Cardiologia",
      clinicalCase: "Paciente masculino, 62a, dor precordial opressiva irradiada para MSE há 2h + sudorese",
      status: "ESTUDANDO",
      manualUrgency: "AUTO",
      dueDate: addHours(now, 18),
      scheduledDate: addHours(now, 18),
      summaryNotes:
        "Objetivos do fechamento:\n- Diferenciar IAMCSST, IAMSSST e Angina Instável pelo ECG e troponina ultrassensível.\n- Conduta imediata na sala de emergência (MONABCH atualizado / dupla antiagregação + anticoagulação).\n- Critérios de reperfusão: ICP primária (< 90 min) vs fibrinólise (< 30 min se transferência > 120 min).\n- Estratificação de risco (escores HEART, GRACE e TIMI).",
      keyTopicsJson: JSON.stringify([
        "ECG 12 derivações em < 10 min",
        "Troponina ultrassensível (curva 0h/1h)",
        "Dupla antiagregação (AAS + P2Y12)",
        "ICP primária vs Fibrinólise",
        "Complicações mecânicas do IAM",
      ]),
      sourceType: "MANUAL",
      orderIndex: 0,
    },
  });

  const farmacoLesson = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "Farmacologia · Antiagregantes Plaquetários, Anticoagulantes e Nitratos",
      category: "FARMACOLOGIA",
      specialty: "Farmacologia Clínica",
      clinicalCase: "Manejo antitrombótico na fase aguda e prevenção secundária da SCA",
      status: "PENDENTE",
      manualUrgency: "AUTO",
      dueDate: addHours(now, 42),
      scheduledDate: addHours(now, 42),
      summaryNotes:
        "Revisar mecanismos de ação e contraindicações:\n- AAS: inibição irreversível da COX-1 (reduz TXA2).\n- Clopidogrel, Prasugrel e Ticagrelor: inibidores do receptor P2Y12.\n- Heparina Não Fracionada (HNF) vs Enoxaparina vs Fondaparinux.\n- Nitratos: contraindicação absoluta em uso recente de inibidores da PDE-5 e IAM de ventrículo direito.",
      keyTopicsJson: JSON.stringify([
        "AAS (COX-1 / TXA2)",
        "Inibidores P2Y12",
        "HNF vs HBPM (Enoxaparina)",
        "Contraindicações de Nitratos",
      ]),
      sourceType: "MANUAL",
      orderIndex: 1,
    },
  });

  const hacLesson = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "HAC · Semiologia Cardiovascular, Ausculta e Leitura Sistemática de ECG",
      category: "HAC",
      specialty: "Semiologia & HAC",
      clinicalCase: "Estação prática de identificação de supra de ST por parede acometida",
      status: "REVISAO",
      manualUrgency: "AUTO",
      dueDate: addDays(now, 2),
      scheduledDate: addDays(now, 2),
      summaryNotes:
        "Mapeamento das paredes no ECG:\n- Parede inferior: DII, DIII, aVF (artéria coronária direita -> pesquisar V3R/V4R para IAM de VD!).\n- Parede anterior extensa: V1-V6, DI e aVL (descendente anterior).\n- Parede lateral alta: DI e aVL.\n- Classificação de Killip-Kimball à beira-leito (I a IV).",
      keyTopicsJson: JSON.stringify([
        "Paredes do ECG (DII/DIII/aVF vs V1-V6)",
        "Derivações V3R e V4R no IAM de VD",
        "Classificação de Killip-Kimball",
      ]),
      sourceType: "MANUAL",
      orderIndex: 2,
    },
  });

  const cirurgicaLesson = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "Clínica Cirúrgica · Abdome Agudo Inflamatório (Apendicite e Colecistite)",
      category: "CLINICA_CIRURGICA",
      specialty: "Clínica Cirúrgica",
      clinicalCase: "Paciente feminina, 28a, dor migratória periumbilical para FID + febre baixa",
      status: "PENDENTE",
      manualUrgency: "AUTO",
      dueDate: addDays(now, 3),
      scheduledDate: addDays(now, 3),
      summaryNotes:
        "Pontos essenciais:\n- Escore de Alvarado para estratificação na apendicite aguda.\n- Sinais semiológicos: Blumberg, Rovsing, Lapinsky, Dunphy, Psoas e Obturador.\n- Critérios de Tokyo (TG18) para diagnóstico e gravidade de colecistite aguda (Sinal de Murphy + USG com parede > 4mm e líquido pericolecístico).",
      keyTopicsJson: JSON.stringify([
        "Escore de Alvarado",
        "Sinais de Blumberg e Rovsing",
        "Critérios de Tokyo (Colecistite)",
        "Indicação de colecistectomia precoce",
      ]),
      sourceType: "MANUAL",
      orderIndex: 3,
    },
  });

  const conferenciaLesson = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "Conferência · Diagnóstico Diferencial de Dor Torácica Ameaçadora à Vida",
      category: "CONFERENCIA",
      specialty: "Emergência & UTI",
      clinicalCase: "As 5 grandes causas fatais de dor torácica no pronto-socorro",
      status: "PENDENTE",
      manualUrgency: "AUTO",
      dueDate: addDays(now, 4),
      scheduledDate: addDays(now, 4),
      summaryNotes:
        "Memorizar os 5 diagnósticos fatais que não podem passar despercebidos:\n1. Síndrome Coronariana Aguda (SCA)\n2. Dissecção Aguda de Aorta (dor rasgante irradiada para dorso + diferença de PA entre membros)\n3. Tromboembolismo Pulmonar (TEP — escore de Wells + D-dímero/AngioTC)\n4. Pneumotórax Hipertensivo (diagnóstico clínico — descompressão imediata!)\n5. Ruptura Esofágica (Síndrome de Boerhaave).",
      keyTopicsJson: JSON.stringify([
        "Dissecção de Aorta (Stanford A vs B)",
        "TEP e Escore de Wells",
        "Pneumotórax Hipertensivo",
        "Síndrome de Boerhaave",
      ]),
      sourceType: "MANUAL",
      orderIndex: 4,
    },
  });

  const casoAblLesson = await prisma.lesson.create({
    data: {
      weekId: week1.id,
      title: "Caso Clínico ABL · Dispneia Aguda e Edema Agudo de Pulmão",
      category: "CASO_CLINICO",
      specialty: "Pneumologia",
      clinicalCase: "Apresentação em grupo ABL — manejo ventilatório e diurético inicial",
      status: "CONCLUIDO",
      manualUrgency: "AUTO",
      dueDate: addDays(now, -1),
      scheduledDate: addDays(now, -1),
      summaryNotes:
        "EAP hipertensivo: VNI (CPAP/BiPAP) precoce reduz intubação + vasodilatador venoso/arterial (nitroglicerina) + furosemida IV se congestão volêmica.",
      keyTopicsJson: JSON.stringify([
        "VNI (CPAP/BiPAP) no EAP",
        "Vasodilatação com Nitroglicerina",
        "Perfil hemodinâmico de Stevenson (Quente-Úmido)",
      ]),
      sourceType: "MANUAL",
      orderIndex: 5,
    },
  });

  // Aula na semana 2 para demonstrar troca de semana
  await prisma.lesson.create({
    data: {
      weekId: week2.id,
      title: "Tutoria 02 · Sepse e Choque Séptico (Bundle de 1 Hora)",
      category: "TUTORIA",
      specialty: "Infectologia",
      clinicalCase: "Paciente 74a com ITU complicada evoluindo com hipotensão e lactato 4,2 mmol/L",
      status: "PENDENTE",
      manualUrgency: "AUTO",
      dueDate: addDays(now, 8),
      scheduledDate: addDays(now, 8),
      summaryNotes:
        "Surviving Sepsis Campaign: lactato, hemoculturas antes do antibiótico, ATB amplo espectro em 1h, cristaloide 30 mL/kg e noradrenalina para PAM >= 65 mmHg.",
      keyTopicsJson: JSON.stringify([
        "Bundle de 1 hora",
        "Critérios Sepsis-3 (SOFA >= 2)",
        "Noradrenalina 1ª escolha",
      ]),
      sourceType: "MANUAL",
      orderIndex: 0,
    },
  });

  // Flashcards iniciais da Semana 1 (misturando Tutoria, Farmaco, HAC, Cirúrgica, Conferência)
  await prisma.flashcard.createMany({
    data: [
      // Tutoria SCA
      {
        lessonId: tutoriaSca.id,
        question: "Qual o tempo máximo recomendado para realização e interpretação do ECG de 12 derivações em paciente com dor torácica sugestiva de SCA?",
        answer: "Até 10 minutos após a chegada do paciente ao pronto-socorro.",
        hint: "Pense na meta porta-ECG da diretriz de SCA.",
        cardType: "PERGUNTA_DIRETA",
        source: "MANUAL",
      },
      {
        lessonId: tutoriaSca.id,
        question: "No IAMCSST, quando preferir fibrinólise em vez de angioplastia primária (ICP)?",
        answer: "Quando não houver hemodinâmica disponível no serviço e o tempo estimado entre o diagnóstico e a passagem do fio-guia na ICP (transferência) for superior a 120 minutos (e não houver contraindicações absolutas à fibrinólise, idealmente feita em até 10-30 min).",
        hint: "Regra dos 120 minutos de transferência.",
        cardType: "CASO_CLINICO",
        source: "MANUAL",
      },
      {
        lessonId: tutoriaSca.id,
        question: "Quais derivações definem IAM de parede inferior e quais derivações adicionais devem ser solicitadas obrigatoriamente nesse cenário?",
        answer: "Parede inferior: DII, DIII e aVF. Deve-se solicitar imediatamente V3R e V4R (para avaliar IAM de Ventrículo Direito) e V7, V8, V9 (para avaliar parede dorsal/posterior).",
        hint: "Lembre do risco de usar nitrato no IAM de VD.",
        cardType: "DIAGNOSTICO_DIFERENCIAL",
        source: "MANUAL",
      },
      // Farmacologia
      {
        lessonId: farmacoLesson.id,
        question: "Qual o mecanismo de ação do AAS na Síndrome Coronariana Aguda e por que seu efeito dura toda a vida útil da plaqueta?",
        answer: "Acetila e inibe irreversivelmente a enzima ciclo-oxigenase 1 (COX-1), bloqueando a síntese de Tromboxano A2 (TXA2). Como as plaquetas são anucleadas e não sintetizam nova COX-1, o efeito dura 7 a 10 dias.",
        hint: "COX-1 e plaquetas anucleadas.",
        cardType: "FARMACOLOGIA",
        source: "MANUAL",
      },
      {
        lessonId: farmacoLesson.id,
        question: "Quais são as duas contraindicações clássicas ao uso de nitratos (ex: nitroglicerina/dinitrato de isossorbida) na dor torácica?",
        answer: "1) Uso recente de inibidores da fosfodiesterase-5 (sildenafila/vardenafila nas últimas 24h ou tadalafila nas últimas 48h) pelo risco de hipotensão grave refratária; 2) Infarto de Ventrículo Direito (pré-carga dependente) ou hipotensão (PAS < 90 mmHg).",
        hint: "PDE-5 e pré-carga do VD.",
        cardType: "FARMACOLOGIA",
        source: "MANUAL",
      },
      {
        lessonId: farmacoLesson.id,
        question: "Entre Clopidogrel, Prasugrel e Ticagrelor, qual deles é um inibidor reversível do receptor P2Y12 e não depende de ativação hepática (pró-fármaco)?",
        answer: "Ticagrelor (ação direta e reversível no receptor P2Y12, com início de ação mais rápido e menor variabilidade genética que o clopidogrel).",
        hint: "Prasugrel e Clopidogrel são tienopiridinas irreversíveis.",
        cardType: "FARMACOLOGIA",
        source: "MANUAL",
      },
      // HAC
      {
        lessonId: hacLesson.id,
        question: "Na classificação clínica de Killip-Kimball à beira-leito no IAM, o que caracteriza Killip II e Killip III?",
        answer: "Killip II: estertores pulmonares em até 50% dos campos pulmonares (bases), presença de B3 ou turgência jugular. Killip III: edema agudo de pulmão franco (estertores > 50% dos campos pulmonares).",
        hint: "Killip I = sem congestão; Killip IV = choque cardiogênico.",
        cardType: "PERGUNTA_DIRETA",
        source: "MANUAL",
      },
      {
        lessonId: hacLesson.id,
        question: "Qual artéria coronária está tipicamente acometida em um supradesnivelamento de ST em V1 a V4?",
        answer: "Artéria Descendente Anterior (ADA), responsável pela irrigação da parede anterosseptal/anterior do ventrículo esquerdo.",
        hint: "V1-V2 septal, V3-V4 anterior.",
        cardType: "DIAGNOSTICO_DIFERENCIAL",
        source: "MANUAL",
      },
      // Clínica Cirúrgica
      {
        lessonId: cirurgicaLesson.id,
        question: "Qual a diferença entre o Sinal de Blumberg e o Sinal de Rovsing na semiologia da apendicite aguda?",
        answer: "Blumberg: dor à descompressão brusca no ponto de McBurney (indica irritação peritoneal). Rovsing: dor na fossa ilíaca direita quando se realiza palpação profunda na fossa ilíaca esquerda (por deslocamento retrógrado de gases no cólon).",
        hint: "Um testa irritação peritoneal local, o outro palpa o lado contralateral.",
        cardType: "PERGUNTA_DIRETA",
        source: "MANUAL",
      },
      {
        lessonId: cirurgicaLesson.id,
        question: "Quais são os 3 pilares dos Critérios de Tokyo (TG18) para o diagnóstico definitivo de Colecistite Aguda?",
        answer: "A) Sinais locais de inflamação (Sinal de Murphy ou dor/massa em HCD); B) Sinais sistêmicos (febre, PCR elevada ou leucocitose); C) Achados de imagem característicos (USG com espessamento parietal > 4 mm, cálculo impactado, líquido pericolecístico ou Murphy ultrassonográfico). Diagnóstico definitivo = 1 item de A + 1 de B + C.",
        hint: "Local (A) + Sistêmico (B) + Imagem (C).",
        cardType: "DIAGNOSTICO_DIFERENCIAL",
        source: "MANUAL",
      },
      // Conferência
      {
        lessonId: conferenciaLesson.id,
        question: "Paciente hipertenso de 65 anos chega com dor torácica súbita 'rasgante' irradiada para região interescapular e diferença de 28 mmHg na PA entre os braços. Qual a principal hipótese e a conduta inicial imediata?",
        answer: "Dissecção Aguda de Aorta. Conduta inicial: controle imediato de frequência cardíaca (FC < 60 bpm) PRIMEIRO com betabloqueador IV (esmolol/labetalol/metoprolol) e depois controle de PAS (100-120 mmHg) + analgesia com opioide + AngioTC de aorta (se estável).",
        hint: "Sempre controlar FC antes da PA para evitar taquicardia reflexa e aumento da força de cisalhamento!",
        cardType: "CASO_CLINICO",
        source: "MANUAL",
      },
      {
        lessonId: conferenciaLesson.id,
        question: "Por que NÃO se deve solicitar radiografia de tórax antes da descompressão em um paciente com suspeita clínica de Pneumotórax Hipertensivo?",
        answer: "Porque o diagnóstico é estritamente clínico (dispneia grave, hipotensão/choque obstrutivo, turgência jugular, hipertimpanismo e abolição do murmúrio vesicular unilateral). Aguardar exame de imagem atrasa a toracocentese de alívio e leva à parada cardiorrespiratória.",
        hint: "Choque obstrutivo = descompressão imediata!",
        cardType: "CASO_CLINICO",
        source: "MANUAL",
      },
      // Caso Clínico ABL
      {
        lessonId: casoAblLesson.id,
        question: "No Edema Agudo de Pulmão (EAP) cardiogênico com perfil 'Quente e Úmido' e hipertensão, qual intervenção respiratória reduz comprovadamente a necessidade de intubação orotraqueal?",
        answer: "Ventilação Não Invasiva (VNI — CPAP ou BiPAP), que recruta alvéolos, melhora a oxigenação e reduz pré-carga e pós-carga do ventrículo esquerdo.",
        hint: "Pressão positiva não invasiva.",
        cardType: "CASO_CLINICO",
        source: "MANUAL",
      },
    ],
  });

  console.log("Seed concluído com sucesso! Módulo 1, 2 semanas, 7 aulas e 13 flashcards criados.");
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
