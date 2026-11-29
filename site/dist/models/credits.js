(() => {
  const attribution='https://creativecommons.org/licenses/by/4.0/';
  const cars=[
    ['Bugatti Veyron 16.4','Abdul.Hannan','https://sketchfab.com/3d-models/bugatti-veyron-164-f5e9b76a11604276aacd468c8332f4ea'],
    ['Lamborghini Aventador','Arion Digital','https://sketchfab.com/3d-models/lamborghini-aventador-888e37a3641d4f7b94bc1a39396e2441'],
    ['Ferrari 458 Italia','vicent091036','https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6'],
    ['Porsche 918 Spyder','Black Snow','https://sketchfab.com/3d-models/porsche-918-free-ec8eebcdbf534bbba151375b9992f6d7']
  ];
  window.BayCredits=cars.map(([name,by,url])=>({name,by,url,license:'CC BY 4.0',terms:attribution}));
  window.BayCredits.push(
    {name:'赛力斯 SF5',by:'游戏原创模型，参考 2021 款华为智选 SF5',url:'https://consumer.huawei.com/dam/content/dam/huawei-cbg-site/en/mkt/about-us/milestones/2021/april.jpg'},
    {name:'Asphalt 04',by:'Poly Haven · 路面扫描',url:'https://polyhaven.com/a/asphalt_04',license:'CC0',terms:'https://creativecommons.org/publicdomain/zero/1.0/'},
    {name:'Kloofendal 48d Partly Cloudy',by:'Greg Zaal、Jarod Guest · 天空摄影',url:'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky',license:'CC0',terms:'https://creativecommons.org/publicdomain/zero/1.0/'},
    {name:'Alps Field',by:'Andreas Mischok · 岩壁与林带摄影',url:'https://polyhaven.com/a/alps_field',license:'CC0',terms:'https://creativecommons.org/publicdomain/zero/1.0/'},
    {name:'Studio Small 09',by:'Poly Haven · 摄影棚环境光',url:'https://polyhaven.com/a/studio_small_09',license:'CC0',terms:'https://creativecommons.org/publicdomain/zero/1.0/'}
  );
})();
