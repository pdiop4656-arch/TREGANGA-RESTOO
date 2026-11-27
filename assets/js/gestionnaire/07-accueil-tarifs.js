/* TerangaResto — 07-accueil-tarifs (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

function toggleFaq(i){ faqOpenIndex = faqOpenIndex===i ? null : i; renderFaq(); }

function setPricingPeriod(period){
  state.yearly = period === 'annual';
  renderPricing();
}

function togglePeriod(){
  setPricingPeriod(state.yearly ? 'monthly' : 'annual');
}