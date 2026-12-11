import Image from "next/image";
const categories=[
  {label:"Casamentos",photo:"/invite-assets/casal.jpg",caption:"O início de uma nova história."},
  {label:"Aniversários",photo:"/invite-assets/bolo.jpg",caption:"Mais um ano de memórias."},
  {label:"15 anos",photo:"/invite-assets/festa.jpg",caption:"Uma noite para lembrar."},
  {label:"Chá de bebê",photo:"/invite-assets/ursinho.jpg",caption:"Pequenos grandes amores."},
  {label:"Festas infantis",photo:"/invite-assets/baloes.jpg",caption:"A magia da infância."},
  {label:"Formaturas",photo:"/invite-assets/formatura.jpg",caption:"Uma conquista para celebrar."},
  {label:"Festas temáticas",photo:"/invite-assets/mesa.jpg",caption:"Momentos para compartilhar."},
  {label:"Datas especiais",photo:"/invite-assets/natal.svg",caption:"Reúna quem faz a diferença."},
];
export function HomeOccasions(){
  return <section id="modelos" className="cp-home-section cp-home-discovery" aria-labelledby="models-title"><div className="cp-home-wrap">
    <p className="cp-home-kicker">Inspiração para cada ocasião</p><h2 className="cp-home-heading" id="models-title">Toda história merece <em>ser celebrada.</em></h2>
    <p className="cp-home-lead">Do primeiro aniversário ao grande dia: momentos diferentes, uma mesma vontade de estar juntos.</p>
    <div className="cp-category-grid">{categories.map(category=><article key={category.label} className="cp-category">
      <div className="cp-category-media"><Image src={category.photo} alt="" fill sizes="(max-width: 800px) 43vw, (max-width: 1320px) 21vw, 284px" quality={category.photo.endsWith(".svg")?undefined:100} unoptimized={category.photo.endsWith(".svg")} className="cp-category-photo"/></div>
      <div className="cp-category-text"><h3>{category.label}</h3><p>{category.caption}</p></div>
    </article>)}</div>
  </div></section>;
}
