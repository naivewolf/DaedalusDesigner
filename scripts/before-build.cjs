// 부품은 빌드할 때 app 폴더에 모두 합쳐지므로 node_modules는 넣지 않는다.
// false를 돌려주면 electron-builder가 PowerShell로 npm list를 부르는 단계도 건너뛴다.
module.exports = async () => false;
